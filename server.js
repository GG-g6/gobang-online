const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const BOARD_SIZE = 15;
let board = Array(BOARD_SIZE).fill().map(() => Array(BOARD_SIZE).fill(0));
let currentTurn = 'black';
let winner = null;
let players = { black: null, white: null };

app.use(express.static(__dirname));

io.on('connection', (socket) => {
    console.log('新连接:', socket.id);

    let assignedRole = null;
    if (!players.black) {
        players.black = socket.id;
        assignedRole = 'black';
    } else if (!players.white) {
        players.white = socket.id;
        assignedRole = 'white';
    } else {
        socket.emit('full', '房间已满，无法加入');
        socket.disconnect();
        return;
    }

    socket.emit('init', {
        role: assignedRole,
        board: board,
        currentTurn: currentTurn,
        winner: winner
    });

    if (assignedRole === 'white' && players.black) {
        io.to(players.black).emit('opponent_joined', '白方已加入');
    } else if (assignedRole === 'black' && players.white) {
        io.to(players.white).emit('opponent_joined', '黑方已加入');
    }

    socket.on('move', (data) => {
        const role = (assignedRole === 'black') ? 'black' : 'white';
        if (role !== currentTurn || winner) return;

        const { row, col } = data;
        if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return;

        board[row][col] = (currentTurn === 'black') ? 1 : 2;

        if (checkWin(row, col, board[row][col])) {
            winner = currentTurn;
        } else if (isBoardFull()) {
            winner = 'draw';
        }

        if (!winner) {
            currentTurn = (currentTurn === 'black') ? 'white' : 'black';
        }

        io.emit('update', { board, currentTurn, winner });
    });

    socket.on('reset', () => {
        if (players.black && players.white) {
            board = Array(BOARD_SIZE).fill().map(() => Array(BOARD_SIZE).fill(0));
            currentTurn = 'black';
            winner = null;
            io.emit('reset', { board, currentTurn, winner });
        }
    });

    socket.on('disconnect', () => {
        console.log('断开连接:', socket.id);
        let disconnectedRole = null;
        if (players.black === socket.id) {
            players.black = null;
            disconnectedRole = 'black';
        } else if (players.white === socket.id) {
            players.white = null;
            disconnectedRole = 'white';
        }

        if (disconnectedRole) {
            const remainingId = disconnectedRole === 'black' ? players.white : players.black;
            if (remainingId) {
                io.to(remainingId).emit('opponent_left', '对手已离开');
            }

            board = Array(BOARD_SIZE).fill().map(() => Array(BOARD_SIZE).fill(0));
            currentTurn = 'black';
            winner = null;
            if (remainingId) {
                io.to(remainingId).emit('reset', { board, currentTurn, winner, waitForOpponent: true });
            }
        }
    });
});

function checkWin(row, col, color) {
    const dirs = [[1,0],[0,1],[1,1],[1,-1]];
    for (let [dx, dy] of dirs) {
        let count = 1;
        for (let step = 1; step < 5; step++) {
            const nr = row + dx*step, nc = col + dy*step;
            if (nr<0||nr>=BOARD_SIZE||nc<0||nc>=BOARD_SIZE||board[nr][nc]!==color) break;
            count++;
        }
        for (let step = 1; step < 5; step++) {
            const nr = row - dx*step, nc = col - dy*step;
            if (nr<0||nr>=BOARD_SIZE||nc<0||nc>=BOARD_SIZE||board[nr][nc]!==color) break;
            count++;
        }
        if (count>=5) return true;
    }
    return false;
}

function isBoardFull() {
    for (let r=0; r<BOARD_SIZE; r++) {
        for (let c=0; c<BOARD_SIZE; c++) {
            if (board[r][c]===0) return false;
        }
    }
    return true;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`服务器运行在端口 ${PORT}`);
});