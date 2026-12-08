const mongoose = require('mongoose')

let cardPhotoSchema = new mongoose.Schema({
    cardKey: {
        type: String,
        required: true,
        unique: true
    },
    player: String,
    year: Number,
    set: String,
    imageUrl: String,
    fetchedAt: {
        type: Date,
        default: Date.now
    }
})

module.exports = mongoose.model('CardPhoto', cardPhotoSchema)