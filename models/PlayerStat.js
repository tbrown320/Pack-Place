//seasons stats dont change so once its looked up its good forever

let mongoose = require('mongoose')

let playerStatSchema = new mongoose.Schema({
    playerKey: {
        type: String,
        unique: true
    },
    player: String,
    playerId: Number, // balldontlie id
    year: Number, // the season start year, card year
    pts: Number,
    reb: Number,
    ast: Number,
    stl: Number,
    blk: Number,
    fgPct: Number,
    fg3Pct: Number,
    ftPct: Number,
    games: Number,
    fetchedAt: Date
})

module.exports = mongoose.model('PlayerStat', playerStatSchema)