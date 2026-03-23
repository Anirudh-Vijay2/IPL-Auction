let socket = null;
let currentRoom = null;
let myTeam = null;
let isRoomOwner = false;
let currentPlayer = null;
let auctionTimer = null;
let timerDuration = 30;

let voicedOnce = false;
let voicedTwice = false;
let voicedLastCall = false;

const bgMusic = document.getElementById('bgMusic');
let isMuted = false;

function toggleMute() {
    isMuted = !isMuted;
    bgMusic.muted = isMuted;
    document.getElementById('muteBtn').textContent = isMuted ? '🔇' : '🔊';
}

function speak(text) {
    if (!('speechSynthesis' in window) || isMuted) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
}

function initSocket() {
    socket = io(window.location.origin, { transports: ['websocket'] });
    
    socket.on('roomCreated', (data) => {
        isRoomOwner = true;
        setupRoom(data);
        document.getElementById('startBtn').disabled = false; // Owner can start
    });

    socket.on('roomJoined', (data) => {
        isRoomOwner = false;
        setupRoom(data);
    });
    
    socket.on('teamsUpdate', (teams) => {
        renderStandings(teams);
        const me = teams.find(t => t.id === socket.id);
        if (me) { myTeam = me; updateBudgetUI(); }
    });

    socket.on('newBid', (bidData) => {
        updateBidDisplay(bidData);
        speak(`${bidData.amount} Crore by ${bidData.teamName}`);
        resetVoiceFlags();
        startCountdown(timerDuration);
    });

    socket.on('playerSold', (data) => {
        clearInterval(auctionTimer);
        if(data.unsold) {
            speak("Unsold.");
            setGavelStatus("UNSOLD");
        } else {
            speak(`SOLD to ${data.buyer} for ${data.amount} Crore.`);
            setGavelStatus("SOLD!");
        }
        loadAvailablePlayers(data.availablePlayers);
        // Don't hide immediately so users see "SOLD"
        setTimeout(() => {
            if (!currentPlayer || currentPlayer.sold) hideAuctionUI();
        }, 4000);
    });

    socket.on('nextPlayer', (data) => {
        showCurrentPlayer(data);
        document.getElementById('playersLeft').textContent = data.playersLeft;
        startCountdown(timerDuration);
    });

    socket.on('auctionStarted', () => {
        document.getElementById('startBtn').disabled = true;
        speak("The auction has begun.");
        bgMusic.volume = 0.5;
        bgMusic.play().catch(() => {});
    });

    socket.on('error', (msg) => alert(msg));
}

function setupRoom(data) {
    currentRoom = data.roomId;
    timerDuration = data.timerDuration || 30;
    document.getElementById('shareCode').textContent = data.roomId;
    document.getElementById('myFranchiseName').textContent = data.team.name;
    showGameScreen();
    loadAvailablePlayers(data.availablePlayers);
    hideModals();
}

function showCreateRoom() { document.getElementById('createRoomModal').classList.remove('hidden'); }
function showJoinModal() { document.getElementById('joinRoomModal').classList.remove('hidden'); }
function hideModals() { document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden')); }

function createRoom() {
    const name = document.getElementById('createTeamName').value.trim();
    const timerRadio = document.querySelector('input[name="auctionTimer"]:checked');
    const timer = timerRadio ? parseInt(timerRadio.value) : 30;
    if (!name) return alert('Enter Name');
    socket.emit('createRoom', { teamName: name, timerDuration: timer });
}

function joinRoom() {
    const code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
    const name = document.getElementById('joinTeamName').value.trim();
    if (!name || !code) return alert('Fill all fields');
    socket.emit('joinRoom', { roomId: code, teamName: name });
}

function toggleRegistry() {
    const content = document.getElementById('registryContent');
    document.getElementById('collapseIcon').style.transform = content.classList.toggle('collapsed') ? 'rotate(-90deg)' : 'rotate(0deg)';
}

function startAuction() { socket.emit('startAuction', { roomId: currentRoom }); }

function placeIncrementalBid(inc) {
    if (!currentPlayer || !myTeam) return;
    
    const currentHigh = currentPlayer.currentBid > 0 ? currentPlayer.currentBid : currentPlayer.basePrice;
    
    let newBid;
    if (currentPlayer.currentBid === 0) {
        newBid = currentPlayer.basePrice; 
    } else {
        newBid = parseFloat((currentHigh + inc).toFixed(2));
    }

    if (newBid > myTeam.budget) return alert('Purse Exhausted!');
    socket.emit('placeBid', { roomId: currentRoom, amount: newBid });
}

function showCurrentPlayer(data) {
    const player = data.player;
    currentPlayer = player;
    document.getElementById('currentAuction').classList.remove('hidden');
    
    document.getElementById('roundLabel').textContent = `ROUND ${data.roundNumber}/${data.totalRounds}: ${data.roundLabel}`;
    
    document.getElementById('bidderStatus').textContent = "";
    resetVoiceFlags();
    document.getElementById('currentPlayerInfo').innerHTML = `
        <h2 style="font-size:2.8rem; font-weight:800">${player.img} ${player.name}</h2>
        <div style="color:var(--text-dim)">${player.role} • ${player.country}</div>
        <div style="font-size: 0.9rem; color: var(--accent-gold)">Base Price: ₹${player.basePrice.toFixed(2)} Cr</div>
    `;
    document.getElementById('currentBid').textContent = `₹${player.basePrice.toFixed(2)} Cr`;
    setGavelStatus("BIDDING OPEN");
    updateBidControls();
}

function startCountdown(sec) {
    clearInterval(auctionTimer);
    let left = sec;
    const el = document.getElementById('countdown');
    const ring = document.getElementById('timerRing');
    el.textContent = left;
    ring.classList.remove('warning');

    auctionTimer = setInterval(() => {
        left--;
        if (left < 0) {
            clearInterval(auctionTimer);
            if (isRoomOwner) socket.emit('auctionTimeout', { roomId: currentRoom });
            return;
        }
        el.textContent = left;
        if (left <= 5) ring.classList.add('warning');

        if (currentPlayer && currentPlayer.bidder) {
            if (left === 6 && !voicedOnce) {
                speak("Going once..."); setGavelStatus("GOING ONCE..."); voicedOnce = true;
            } else if (left === 3 && !voicedTwice) {
                speak("Going twice..."); setGavelStatus("GOING TWICE..."); voicedTwice = true;
            } else if (left === 1 && !voicedLastCall) {
                speak("Last call!"); setGavelStatus("LAST CALL!"); voicedLastCall = true;
            }
        }
    }, 1000);
}

function updateBidDisplay(data) {
    if (!currentPlayer) return;
    currentPlayer.currentBid = data.amount;
    currentPlayer.bidder = data.teamId;
    document.getElementById('currentBid').textContent = `₹${data.amount.toFixed(2)} Cr`;
    document.getElementById('bidderStatus').textContent = `High Bidder: ${data.teamName}`;
    updateBidControls();
}

function updateBidControls() {
    const isMe = currentPlayer && currentPlayer.bidder === socket.id;
    document.getElementById('bidButtons').classList.toggle('hidden', isMe);
    document.getElementById('waitMessage').classList.toggle('hidden', !isMe);
}

function resetVoiceFlags() { voicedOnce = voicedTwice = voicedLastCall = false; }
function setGavelStatus(text) { document.getElementById('gavelStatus').textContent = text; }
function hideAuctionUI() { 
    document.getElementById('currentAuction').classList.add('hidden'); 
    clearInterval(auctionTimer); 
}

function renderStandings(teams) {
    const container = document.getElementById('teamsStandings');
    // Store IDs of sections currently expanded to keep them open after DOM refresh
    const expandedIds = Array.from(container.querySelectorAll('.team-details:not(.hidden)')).map(el => el.id);

    container.innerHTML = teams.map((t, index) => {
        const detailsId = `team-players-${index}`;
        const chevronId = `chevron-team-${index}`;
        const isExpanded = expandedIds.includes(detailsId);
        
        const playersHtml = t.players && t.players.length > 0 
            ? t.players.map(p => `
                <div class="signed-player-row">
                    <span class="sp-name">${p.name}</span>
                    <span class="sp-price">₹${p.amount.toFixed(2)} Cr</span>
                </div>
            `).join('')
            : '<div class="signed-player-row empty">No players signed yet</div>';

        return `
            <div class="standing-group">
                <div class="standing-item" onclick="toggleTeamList('${detailsId}', '${chevronId}')">
                    <div class="team-main">
                        <strong>${t.name}</strong>
                        <small class="team-player-count">${t.players.length} Players</small>
                    </div>
                    <div class="team-purse">
                        <span class="purse-label">₹${t.budget.toFixed(2)} Cr</span>
                        <span id="${chevronId}" class="chevron-icon ${isExpanded ? 'active' : ''}">▼</span>
                    </div>
                </div>
                <div id="${detailsId}" class="team-details ${isExpanded ? '' : 'hidden'}">
                    ${playersHtml}
                </div>
            </div>
        `;
    }).join('');
}

function toggleTeamList(detailsId, chevronId) {
    const el = document.getElementById(detailsId);
    const chevron = document.getElementById(chevronId);
    if (el) {
        el.classList.toggle('hidden');
        chevron.classList.toggle('active');
    }
}

function updateBudgetUI() {
    document.getElementById('budgetLeft').textContent = `₹${myTeam.budget.toFixed(2)} Cr`;
    document.getElementById('myTeamCount').textContent = myTeam.players.length;
}

function loadAvailablePlayers(players) {
    if (!players) return;
    document.getElementById('availablePlayers').innerHTML = players.map(p => `
        <div class="player-card ${p.sold ? 'sold' : ''}">
            <div style="font-weight:700">${p.img} ${p.name}</div>
            <div style="font-size:0.8rem; color:var(--text-dim)">${p.category} | ₹${p.basePrice} Cr</div>
        </div>
    `).join('');
}

function copyRoomCode() {
    const text = document.getElementById('shareCode').textContent;
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
        document.execCommand('copy');
        const btn = document.querySelector('.copy-btn');
        btn.textContent = "✅ Saved";
        setTimeout(() => btn.textContent = "📋 Copy", 2000);
    } catch (err) {}
    document.body.removeChild(textArea);
}

function showGameScreen() { document.getElementById('lobbyScreen').classList.add('hidden'); document.getElementById('gameScreen').classList.remove('hidden'); }
function leaveRoom() { if (confirm('Exit Arena?')) window.location.reload(); }

document.addEventListener('DOMContentLoaded', initSocket);