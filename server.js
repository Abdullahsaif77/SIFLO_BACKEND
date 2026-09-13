const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const PORT = process.env.PORT;
const  connectDb = require("./config/db")
const authRoutes = require("./routes/authRoutes")
const ProductsRoutes = require("./routes/ProductRoutes")

const app = express();
connectDb()

app.use(express.json());
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.urlencoded({ extended: true }));



app.use("/api", authRoutes);
app.use("/api",ProductsRoutes)

app.listen(PORT, () => {
  console.log('Server is running ', PORT);
});
