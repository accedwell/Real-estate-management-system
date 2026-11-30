// Run REMS on your own computer: `npm start`, then open http://localhost:3000
// (on Vercel the files in /public are served by Vercel itself and api/index.js runs the app).
const path = require("path");
const express = require("express");
const app = require("./app");

const server = express();
server.use(express.static(path.join(__dirname, "..", "public"), { index: false }));
server.use(app);

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`REMS running on http://localhost:${port}`));
