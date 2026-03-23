# **🏏 IPL Auction Pro: Elite Strategy Arena**

A high-performance, real-time multiplayer IPL Auction simulator built for cricket enthusiasts and strategy gamers. Experience the thrill of a live auction with realistic player data, dynamic bidding, and an immersive "Live Arena" atmosphere.

## **🌟 Key Features**

* **Real-Time Multiplayer**: Instant bid synchronization across all connected franchises using WebSockets (Socket.io).  
* **Structured Auction Rounds**: Follows the official 6-round format:  
  1. Marquee Players  
  2. Batsmen  
  3. Bowlers  
  4. All-rounders  
  5. Wicketkeepers  
  6. Uncapped Players (Domestic Talent)  
* **Realistic Database**: Pre-loaded with **252 players** (42 per category) featuring actual current and legendary cricketers.  
* **Live Gavel & Voice**: Integrated Speech Synthesis for "Going Once, Going Twice, SOLD\!" to recreate the high-stakes auction environment.  
* **Squad Management**: Real-time budget tracking and collapsible squad lists for every competing franchise.  
* **Premium UI**: A sleek, responsive Glassmorphism design optimized for both desktop and mobile viewing.

## **🛠️ Tech Stack**

* **Frontend**: HTML5, CSS3 (Custom Variables & Grid), Vanilla JavaScript.  
* **Backend**: Node.js, Express.js.  
* **Real-time Communication**: Socket.io.  
* **Audio/Visual**: Web Speech API for live commentary.

## **🚀 Getting Started**

### **Prerequisites**

* [Node.js](https://nodejs.org/) (v16.0.0 or higher)  
* npm (comes with Node.js)

### **Installation**

1. **Clone the repository**:  
   git clone \[https://github.com/your-username/ipl-auction-pro.git\](https://github.com/your-username/ipl-auction-pro.git)  
   cd ipl-auction-pro

2. **Install dependencies**:  
   npm install

3. **Start the server**:  
   npm start

4. **Open the Arena**:  
   Navigate to http://localhost:3000 in your web browser.

## **📁 Project Structure**

/  
├── server.js           \# Express/Socket.io Backend Logic  
├── players.json        \# 252-Player Auction Database  
├── package.json        \# Dependencies & Scripts  
└── public/             \# Static Assets (Frontend)  
    ├── index.html      \# Main Application UI  
    ├── script.js       \# Client-side Logic & Socket Handlers  
    ├── style.css       \# Custom Glassmorphism Styling  
    └── intense-music.mp3 \# Auction Background Theme

## **🎮 How to Play**

1. **Host a Hub**: One user clicks "Establish Hub" to create a room. They can set the "Auction Pace" (15s, 30s, or 45s).  
2. **Invite Friends**: Share the 6-digit **Arena Code** with other players.  
3. **Join Arena**: Other players enter the code and their Franchise Name to join.  
4. **Start Bidding**: The Host starts the auction. Use the **Horizontal Increment Buttons** (+25L, \+50L, \+1.0Cr) to place bids.  
5. **Monitor Purse**: Keep an eye on your ₹100 Cr budget and the signed squads in the sidebar.

## **📄 License**

This project is licensed under the MIT License \- see the [LICENSE](https://www.google.com/search?q=LICENSE) file for details.

## **🤝 Contributing**

Contributions are welcome\! Feel free to open an issue or submit a pull request for new features like "Silent Bidding" or "RTM Cards."

*Created with ❤️ for the Cricket community.*