// Vercel serverless entry point: every request that is not a static file in /public
// is handled by the Express app (see vercel.json rewrites).
module.exports = require("../server/app");
