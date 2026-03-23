const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { 
    cors: { origin: "*", methods: ["GET", "POST"] },
    transports: ['websocket', 'polling']
});

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();
let cachedPlayers = [];

// Official Auction Round Sequence
const ROUND_CONFIG = [
    { id: 'MARQUEE', label: 'Marquee Players' },
    { id: 'BATSMEN', label: 'Batsmen' },
    { id: 'BOWLERS', label: 'Bowlers' },
    { id: 'ALL-ROUNDERS', label: 'All-rounders' },
    { id: 'WICKETKEEPERS', label: 'Wicketkeepers' },
    { id: 'UNCAPPED', label: 'Uncapped Players' }
];

/**
 * Normalizes JSON keys to internal Category IDs
 */
function normalizeCategory(cat) {
    if (!cat) return 'UNCAPPED';
    const c = cat.toUpperCase();
    if (c.includes('MARQUEE')) return 'MARQUEE';
    if (c.includes('BAT')) return 'BATSMEN';
    if (c.includes('BOWL')) return 'BOWLERS';
    if (c.includes('ALL') || c === 'AR') return 'ALL-ROUNDERS';
    if (c.includes('KEEP') || c === 'WK') return 'WICKETKEEPERS';
    return 'UNCAPPED';
}

/**
 * Loads the 252-player database directly from local players.json
 */
function loadPlayersLocal() {
    try {
        const filePath = path.join(__dirname, 'players.json');
        const rawData = fs.readFileSync(filePath, 'utf8');
        const json = JSON.parse(rawData);
        let rawList = [];

        Object.keys(json).forEach(key => {
            if (Array.isArray(json[key])) {
                const categoryId = normalizeCategory(key);
                const playersWithCat = json[key].map(p => ({
                    ...p,
                    category: categoryId,
                    // Standard conversion: 100 Lakhs = 1.00 Crore
                    basePrice: p.base_price_lakh ? p.base_price_lakh / 100 : 0.20,
                    sold: false,
                    currentBid: 0,
                    img: "🏏"
                }));
                rawList = rawList.concat(playersWithCat);
            }
        });
        console.log(`Successfully initialized arena with ${rawList.length} players.`);
        return rawList;
    } catch (e) {
        console.error("Critical error loading players.json:", e.message);
        return [];
    }
}

// Global player cache initialized on server start
cachedPlayers = loadPlayersLocal();

/**
 * Handles round transitions and selects the next player
 */
function triggerNextAutomaticPlayer(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;

    let roundObj = ROUND_CONFIG[room.roundIndex];
    let poolIndices = room.players
        .map((p, i) => (!p.sold && p.category === roundObj.id) ? i : null)
        .filter(v => v !== null);

    // If current round is empty, proceed to the next available category
    while (poolIndices.length === 0 && room.roundIndex < ROUND_CONFIG.length - 1) {
        room.roundIndex++;
        roundObj = ROUND_CONFIG[room.roundIndex];
        poolIndices = room.players
            .map((p, i) => (!p.sold && p.category === roundObj.id) ? i : null)
            .filter(v => v !== null);
    }

    // End of Auction Check
    if (poolIndices.length === 0) {
        io.to(roomId).emit('auctionComplete');
        room.auctionActive = false;
        return;
    }

    const randomIndex = poolIndices[Math.floor(Math.random() * poolIndices.length)];
    room.currentAuction = randomIndex;
    const player = room.players[randomIndex];
    
    // Reset player specific auction state
    player.currentBid = 0;
    player.bidder = null;

    io.to(roomId).emit('nextPlayer', { 
        player: { ...player, index: randomIndex }, 
        roundLabel: roundObj.label,
        roundNumber: room.roundIndex + 1,
        totalRounds: ROUND_CONFIG.length,
        playersLeft: room.players.filter(p => !p.sold).length
    });
}

io.on('connection', (socket) => {
    // HOST: Create a new Arena
    socket.on('createRoom', (data) => {
        const roomId = Math.random().toString(36).substr(2, 6).toUpperCase();
        const team = { 
            id: socket.id, 
            name: data.teamName || "Host Team", 
            budget: 100.0, 
            players: [], 
            isOwner: true 
        };
        
        rooms.set(roomId, {
            id: roomId, 
            teams: [team], 
            players: JSON.parse(JSON.stringify(cachedPlayers)), // Local clone for room
            currentAuction: null, 
            auctionActive: false, 
            ownerId: socket.id,
            timerDuration: data.timerDuration || 30, 
            roundIndex: 0
        });

        socket.join(roomId);
        socket.emit('roomCreated', { 
            roomId, 
            team, 
            availablePlayers: rooms.get(roomId).players, 
            timerDuration: data.timerDuration 
        });
        io.to(roomId).emit('teamsUpdate', [team]);
    });

    // CLIENT: Join an existing Arena
    socket.on('joinRoom', (data) => {
        const room = rooms.get(data.roomId);
        if (!room) return socket.emit('error', 'Arena Code not found.');
        if (room.auctionActive) return socket.emit('error', 'Auction already in progress.');
        
        const team = { 
            id: socket.id, 
            name: data.teamName || `Team ${room.teams.length + 1}`, 
            budget: 100.0, 
            players: [], 
            isOwner: false 
        };
        
        room.teams.push(team);
        socket.join(data.roomId);
        
        socket.emit('roomJoined', { 
            roomId: data.roomId, 
            team, 
            availablePlayers: room.players, 
            timerDuration: room.timerDuration 
        });
        io.to(data.roomId).emit('teamsUpdate', room.teams);
    });

    // HOST: Start the bidding sequence
    socket.on('startAuction', (data) => {
        const room = rooms.get(data.roomId);
        if (!room || socket.id !== room.ownerId) return;
        room.auctionActive = true;
        io.to(data.roomId).emit('auctionStarted');
        triggerNextAutomaticPlayer(data.roomId);
    });

    // FRANCHISE: Place a Bid
    socket.on('placeBid', (data) => {
        const room = rooms.get(data.roomId);
        if (!room || !room.auctionActive || room.currentAuction === null) return;
        
        const player = room.players[room.currentAuction];
        const team = room.teams.find(t => t.id === socket.id);
        
        if (!team) return;

        const bidAmount = parseFloat(data.amount);
        const currentHigh = player.currentBid > 0 ? player.currentBid : player.basePrice;

        // Validation: 
        // 1. First bid must be >= Base Price.
        // 2. Subsequent bids must be strictly higher than the current high bid.
        // 3. User cannot bid against themselves.
        if (player.currentBid === 0) {
            if (bidAmount < player.basePrice) return;
        } else {
            if (bidAmount <= player.currentBid || player.bidder === socket.id) return;
        }

        if (team.budget >= bidAmount) {
            player.currentBid = parseFloat(bidAmount.toFixed(2));
            player.bidder = socket.id;
            io.to(data.roomId).emit('newBid', { 
                amount: player.currentBid, 
                teamId: socket.id, 
                teamName: team.name 
            });
        }
    });

    // HOST: Finalize current player auction
    socket.on('auctionTimeout', (data) => {
        const room = rooms.get(data.roomId);
        if (!room || room.currentAuction === null || socket.id !== room.ownerId) return;
        
        const player = room.players[room.currentAuction];
        if (player.bidder) {
            const buyer = room.teams.find(t => t.id === player.bidder);
            player.sold = true;
            player.soldPrice = player.currentBid;
            
            // Subtract price and add to squad for collapsible list
            buyer.budget = parseFloat((buyer.budget - player.currentBid).toFixed(2));
            buyer.players.push({ 
                name: player.name, 
                amount: player.currentBid,
                category: player.category 
            });
            
            io.to(data.roomId).emit('playerSold', { 
                buyer: buyer.name, 
                amount: player.currentBid, 
                availablePlayers: room.players 
            });
            io.to(data.roomId).emit('teamsUpdate', room.teams);
        } else {
            io.to(data.roomId).emit('playerSold', { unsold: true, availablePlayers: room.players });
        }
        
        room.currentAuction = null;
        // Interval between players (animation time)
        setTimeout(() => triggerNextAutomaticPlayer(data.roomId), 5000);
    });

    socket.on('disconnect', () => {
        for (let [roomId, room] of rooms.entries()) {
            const initialCount = room.teams.length;
            room.teams = room.teams.filter(t => t.id !== socket.id);
            if (room.teams.length !== initialCount) {
                io.to(roomId).emit('teamsUpdate', room.teams);
            }
            if (room.teams.length === 0) rooms.delete(roomId);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Arena Backend live on port ${PORT}`));