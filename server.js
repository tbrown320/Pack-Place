require('dotenv').config()

// server.js

// set up ======================================================================
// get all the tools we need
const express = require('express');
const app = express();
const port = process.env.PORT || 8081;
const mongoose = require('mongoose');
const passport = require('passport');
const flash = require('connect-flash');

const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const session = require('express-session');

const configDB = require('./config/database.js');

// safety checks ===============================================================
// a missing .env value used to fail silently (blank pages / "Cannot GET /"),
// so say exactly what is missing up front
if (!configDB.url) {
    console.error('MONGO_URI is not set. Add it to your .env file (or your host\'s environment variables).');
    process.exit(1);
}
if (!process.env.SESSION_SECRET) {
    console.warn('SESSION_SECRET is not set; using a temporary secret. Logins will reset when the server restarts.');
}
if (!process.env.REEF_API_KEY) {
    console.warn('REEF_API_KEY is not set; card photos and market prices will not load.');
}

// log any promise error we missed instead of letting Node shut the server down
process.on('unhandledRejection', function (err) {
    console.log('unhandled promise error:', err && err.message ? err.message : err);
});

require('./config/passport')(passport); // pass passport for configuration

// set up our express application
app.use(morgan('dev')); // log every request to the console
app.use(cookieParser()); // read cookies (needed for auth)
app.use(bodyParser.json()); // get information from html forms
app.use(bodyParser.urlencoded({ extended: true })); //use instead of bodyParser to read values from the form
app.use(express.static('public'))


app.set('view engine', 'ejs'); // set up ejs for templating

// required for passport
app.use(session({
    secret: process.env.SESSION_SECRET || require('crypto').randomBytes(32).toString('hex'), // session secret
    resave: true,
    saveUninitialized: true
}));
app.use(passport.initialize());
app.use(passport.session()); // persistent login sessions
app.use(flash()); // use connect-flash for flash messages stored in session

// configuration ===============================================================
// connect to the database FIRST, then add the routes and start listening,
// so no request can arrive before the routes exist
mongoose.connect(configDB.url, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(function () {
        const db = mongoose.connection;
        require('./app/routes.js')(app, passport, db);
        // launch ======================================================================
        app.listen(port, function () {
            console.log('The magic happens on port ' + port);
        });
    })
    .catch(function (err) {
        console.error('Could not connect to MongoDB:', err.message);
        console.error('Check MONGO_URI and that your IP is allowed in MongoDB Atlas (Network Access).');
        process.exit(1);
    });
