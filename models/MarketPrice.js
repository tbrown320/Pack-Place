// models/MarketPrice.js cached market price everyday to display in ticker

let mongoose = require('mongoose')

let marketPriceSchema = new mongoose.Schema({
    query: String, //the search that found the card
    label: String, //the watchlist label
    player: String, //printed by ticker first
    year: Number, //printed second
    company: String, //for grouping cards by company
    gradeLabel: String, //grade the price belongs to
    productName: String,
    marketPrice: Number, //stored in dollars
    fetchedAt: Date //when price was fetched
})

module.exports = mongoose.model('MarketPrice', marketPriceSchema)