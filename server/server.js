require("dotenv").config();
const mongoose = require("mongoose");
const { loadConfig } = require("./config");
const { createApp } = require("./app");

const config = loadConfig();
const app = createApp(config);

mongoose
  .connect(config.mongoUri)
  .then(() => {
    console.log("MongoDB connected");
    app.listen(config.port, () => console.log(`Server running on port ${config.port}`));
  })
  .catch((error) => {
    console.log("MongoDB connection error:", error.message);
    process.exit(1);
  });
