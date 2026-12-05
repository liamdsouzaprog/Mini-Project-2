// =====================================================================
//  Helper functions
// =====================================================================

function cell(index) {
    return document.getElementById('c' + (index + 1));
}

function setCell(index, mark) {
    cell(index).textContent = mark;
}

function setLabel(id, text) {
    document.getElementById(id).textContent = text;
}

function addChatLine(text) {
    const chatLog = document.getElementById('chat-log');
    chatLog.value += text + '\n';
    chatLog.scrollTop = chatLog.scrollHeight;
}

// Adds a function to each cell that calls everything in cell click
// handlers.  The handlers will need the index rather than the button,
// so it's passed explicitly rather than using event.target .
const cellClickHandlers = [];
for (let i = 0; i < 9; i++) {
    cell(i).onclick = () => {
        for (const handler of [...cellClickHandlers]) {
            handler(i);
        }
    };
}

// Adds a function to the list of handlers and returns
// a function to call to remove the handler.
function onCellClick(handler) {
    cellClickHandlers.push(handler);
    return () => {
        const pos = cellClickHandlers.indexOf(handler);
        if (pos !== -1) cellClickHandlers.splice(pos, 1);
    };
}

// =====================================================================
//  Connection between tabs (Already works)
//  BroadcastChannel sends a message to every other tab that opened a
//  channel with the same name. It never sends back to yourself.
// =====================================================================
class Connection {
    constructor(room) {
        this.id = Math.random().toString(36).slice(2, 6);   // short random id for this tab
        this.channel = new BroadcastChannel('tictactoe-' + room);
        this.handlers = [];

        // Runs every time ANOTHER tab sends something on this channel.
        this.channel.onmessage = (event) => {
            const msg = event.data;
            console.log('received', msg);
            for (const handler of [...this.handlers]) {
                handler(msg);
            }
        };
    }

    // Send a message object to the other tab(s). Adds "from" = this tab's id.
    // Example: conn.send({ type: 'move', index: 4, n: 0 });
    // postMessage is an asynchronous method of BroadcastChannel
    send(msg) {
        const fullMsg = { ...msg, from: this.id };
        console.log('sent', fullMsg);
        this.channel.postMessage(fullMsg);
    }

    // Call handler(msg) for every incoming message.
    // Returns a function that can be called to stop listening
    // Example:
    //   const stop = conn.onMessage(msg => console.log(msg));
    //   stop();
    onMessage(handler) {
        this.handlers.push(handler);
        // When the returned function is called the handler is removed
        // Note: the handler is remembered through the closure
        return () => {
            this.handlers = this.handlers.filter(h => h !== handler);
        };
    }
}

// =====================================================================
//  Connect button + chat (this already works)
// =====================================================================
let conn = null;

document.getElementById('connect-btn').onclick = () => {
    const room = document.getElementById('room-txt').value || 'room-1';
    conn = new Connection(room);
    setLabel('tab-lbl', 'Connected as tab ' + conn.id);

    document.getElementById('connect-btn').disabled = true;
    document.getElementById('room-txt').disabled = true;
    document.getElementById('host-btn').disabled = false;
    document.getElementById('join-btn').disabled = false;
    document.getElementById('chat-txt').disabled = false;
    document.getElementById('chat-btn').disabled = false;

    // Show chat messages from the other tab
    // Note: This is a regular function, not asynchronous.
    // The asynchronous part comes from the fact that postMessage
    // sends messages asynchronously that are queued to be
    // handled one at a time by the channel's onmessage
    // function.
    conn.onMessage((msg) => {
        if (msg.type === 'chat') {
            addChatLine(msg.from + ': ' + msg.text);
        }
    });
};

document.getElementById('chat-btn').onclick = () => {
    const input = document.getElementById('chat-txt');
    if (input.value === '') return;
    conn.send({ type: 'chat', text: input.value });   // Send to the other tab
    addChatLine('me: ' + input.value);
    input.value = '';
};

document.getElementById('host-btn').onclick = () => {
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsHost();
};

document.getElementById('join-btn').onclick = () => {
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsGuest();
};


// #####################################################################
//  The following functions are for you to fill in according
//  to the instructions in the README. You may add additional functions
//  to call from inside these ones if it makes writing the code easier
//  or reading it more understandable.
//
// It is also allowed to turn any of the async functions into promise
// chaining if desired, however I believe it is more difficult. You'll
// be graded on the presence of required functionality, not individual
// functions.
// #####################################################################


const TURN_TIME_MS = 60 * 1000;   // 60 seconds per move
let opponentId = null;           // the other player's tab id

// Checks the board for a winner or a draw
function checkWinner(board) {

    // All possible winning combinations
    const winningCombinations = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6]
    ];

    // Checks if all three cells in a combination have the same mark
    for (const [a, b, c] of winningCombinations) {
        if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }

    // Returns a draw if there are no empty cells left
    if (!board.includes(null)) {
        return 'draw';
    }

    // Returns null if the game is still going
    return null;
}


// Waits for the player to click an empty cell
function waitForClick(board, timeoutMs) {
    return new Promise((resolve) => {

        // Waits for a valid click and ignores occupied cells
        const stop = onCellClick((index) => {
            if (board[index] !== null) {
                return;
            }

            // Stops listening once a valid cell is clicked
            stop();
            resolve(index);
        });

        // Returns null if the player runs out of time
        if (timeoutMs !== undefined) {
            setTimeout(() => {
                stop();
                resolve(null);
            }, timeoutMs);
        }
    });
}


// Waits for a message of one of the specified types
function waitForMessage(types, timeoutMs) {
    return new Promise((resolve) => {

        // Ignores messages that are not in the types array
        const stop = conn.onMessage((msg) => {
            if (!types.includes(msg.type)) {
                return;
            }

            // Stops listening once the required message is received
            stop();
            resolve(msg);
        });

        // Returns null if no message is received in time
        if (timeoutMs !== undefined) {
            setTimeout(() => {
                stop();
                resolve(null);
            }, timeoutMs);
        }
    });
}


// Starts the game as the host
async function startAsHost() {
    setLabel('game-over-lbl', 'Waiting for someone to join...');

    // Waits for a guest to send a hello message
    const msg = await waitForMessage(['hello']);
    opponentId = msg.from;

    // Sends a welcome message to the guest
    conn.send({ type: 'welcome', to: opponentId });

    // Starts the game with the host playing X
    await playGame('X');
}


// Starts the game as the guest
async function startAsGuest() {
    setLabel('game-over-lbl', 'Looking for a host...');

    // Keeps sending hello until a host responds
    while (true) {
        conn.send({ type: 'hello' });

        // Waits one second for a welcome message
        const msg = await waitForMessage(['welcome'], 1000);

        // Checks if the welcome message is meant for this tab
        if (msg !== null && msg.to === conn.id) {
            opponentId = msg.from;
            break;
        }
    }

    // Starts the game with the guest playing O
    await playGame('O');
}


// Handles the game and alternates between the two players
async function playGame(myMark) {

    // Initializes the board, starting player and move number
    const board = Array(9).fill(null);
    let turn = 'X';
    let moveNumber = 0;

    // Displays the player's mark and clears the waiting message
    setLabel('me-lbl', myMark);
    setLabel('game-over-lbl', '');

    // Continues playing until there is a winner or a draw
    while (checkWinner(board) === null) {

        // Displays whose turn it is and starts the countdown
        setLabel('next-lbl', turn);
        const stopCountdown = startCountdown(TURN_TIME_MS);

        if (turn === myMark) {

            // Waits for the player to click an empty cell
            const index = await waitForClick(board, TURN_TIME_MS);
            stopCountdown();

            // Ends the game if the player runs out of time
            if (index === null) {
                conn.send({ type: 'forfeit' });
                setLabel('game-over-lbl', 'You ran out of time. You lose.');
                return;
            }

            // Updates the board and sends the move to the opponent
            board[index] = turn;
            setCell(index, turn);
            conn.send({ type: 'move', index: index, n: moveNumber });

        } else {

            // Waits for the opponent to make a move or forfeit
            const msg = await waitForMessage(['move', 'forfeit'], TURN_TIME_MS + 1000);
            stopCountdown();

            // Ends the game if the opponent runs out of time
            if (msg === null || msg.type === 'forfeit') {
                setLabel('game-over-lbl', 'No move from your opponent in time. You win!');
                return;
            }

            // Updates the board with the opponent's move
            board[msg.index] = turn;
            setCell(msg.index, turn);
        }

        // Increments the move number and switches players
        moveNumber++;

        if (turn === 'X') {
            turn = 'O';
        } else {
            turn = 'X';
        }
    }

    // Gets the final result of the game
    const winner = checkWinner(board);

    // Displays the result based on who won
    if (winner === 'draw') {
        setLabel('game-over-lbl', "It's a draw!");
    } else if (winner === myMark) {
        setLabel('game-over-lbl', 'You win!');
    } else {
        setLabel('game-over-lbl', 'You lose.');
    }
}


// Displays the time remaining for the current turn
function startCountdown(ms) {
    const endTime = Date.now() + ms;

    // Calculates and displays the number of seconds remaining
    const show = () => {
        const secondsLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        setLabel('timer-lbl', secondsLeft);
    };

    // Displays the timer and updates it every 250 milliseconds
    show();
    const interval = setInterval(show, 250);

    // Stops the countdown and clears the timer
    return () => {
        clearInterval(interval);
        setLabel('timer-lbl', '');
    };
}