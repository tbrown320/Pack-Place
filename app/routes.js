const ObjectId = require('mongodb').ObjectId
const MarketPrice = require('../models/MarketPrice')

//market watchlist, cards you will be focusing on tracking their price.
// market watchlist: 9 super famous cards, three per company
//placed OUTSIDE the module level so it is not rebuild on every page load

let watchlist = [
  // Fleer - three from the 1986 set
  {
    player: 'Michael Jordan', year: 1986, label: 'Michael Jordan 1986 Fleer', company: 'Fleer',
    query: 'michael jordan 1986 fleer', grade: '9'
  },
  {
    player: 'Charles Barkley', year: 1986, label: 'Charles Barkley 1986 Fleer', company: 'Fleer',
    query: 'charles barkley 1986 fleer', grade: '9'
  },
  {
    player: 'Karl Malone', year: 1986, label: 'Karl Malone 1986 Fleer', company: 'Fleer',
    query: 'karl malone 1986 fleer', grade: '9'
  },
  // Topps - three rookie cards
  {
    player: 'LeBron James', year: 2003, label: 'LeBron James 2003 Topps', company: 'Topps',
    query: 'lebron james 2003 topps', grade: '9'
  },
  {
    player: 'Stephen Curry', year: 2009, label: 'Stephen Curry 2009 Topps', company: 'Topps',
    query: 'stephen curry 2009 topps', grade: '9'
  },
  {
    player: 'Kobe Bryant', year: 1996, label: 'Kobe Bryant 1996 Topps', company: 'Topps',
    query: 'kobe bryant 1996 topps', grade: '9'
  },
  // Panini - three Prizm rookies
  {
    player: 'Luka Doncic', year: 2018, label: 'Luka Doncic 2018 Panini Prizm', company: 'Panini',
    query: 'luka doncic 2018 panini prizm', grade: '9'
  },
  {
    player: 'Giannis Antetokounmpo', year: 2013, label: 'Giannis Antetokounmpo 2013 Panini Prizm',
    company: 'Panini',
    query: 'giannis antetokounmpo 2013 panini prizm', grade: '9'
  },
  {
    player: 'Zion Williamson', year: 2019, label: 'Zion Williamson 2019 Panini Prizm', company:
      'Panini',
    query: 'zion williamson 2019 panini prizm', grade: '9'
  }
];


// function turns our card into a search query for SportsCardsPro, so the API find the exact card                                                                            
function buildQuery(card) {
  let part = [card.player, card.year, card.set];
  let clean = [];
  //take the player name, year and set its from and combine them into one string
  part.forEach(function (part) {
    if (part) {
      clean.push(String(part).trim());
    }
  });
  return clean.join(' ');
}

// pick the market price that matches a Pack Place grade.
// the grade arrives as free text ("9", "PSA 10", "Raw"), so pull the number out first, then choose the field.
function pickPrice(row, gradeText) {
  if (!row || !row.prices) { return null; }
  let text = String(gradeText || '').toLowerCase();
  // work out which source_key matches this grade
  let key = 'used';
  if (text.indexOf('raw') !== -1 || text.indexOf('ungraded') !== -1) {
    key = 'used';
  } else {
    let num = parseFloat(text.replace(/[^0-9.]/g, ''));
    if (num >= 10) { key = 'manualonly'; }
    else if (num >= 9.5) { key = 'boxonly'; }
    else if (num >= 9) { key = 'graded'; }
    else if (num >= 8) { key = 'new'; }
    else if (num >= 7) { key = 'cib'; }
  }
  // look through the prices list for that key
  let found = null;
  row.prices.forEach(function (p) {
    if (p.source_key === key) {
      found = p.price_usd;
    }
  });
  return found;
}


function fetchAndSaveCards(item, done) {
  fetch('https://api.reefapi.com/sportscardspro/v1/search', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.REEF_API_KEY,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      query: item.query,
      sport: 'basketball-cards',
      exclude_variants: true
    })
  })
    .then(function (res) {
      return res.json();
    })
    .then(function (result) {
      // the API returns data as an object with a rows list inside it,
      // not a list itself — so take the first row from rows
      let rows = result.data.rows || result.data;
      if (!result.ok || !rows || rows.length === 0) {
        console.log('no market price for:', item.query)
        return done()
      }
      let row = rows[0]
      let price = pickPrice(row, item.grade)
      if (price === null) {
        console.log('no price for grade', item.grade, item.query)
        return done()
      }

      // we have one document per query: update or create it
      MarketPrice.updateOne(
        { query: item.query },
        {
          label: item.label,
          player: item.player,
          year: item.year,
          company: item.company,
          gradeLabel: item.grade,
          productName: row.name || item.label,
          marketPrice: price,
          fetchedAt: new Date()
        },
        { upsert: true }
        ,
        function (err) {
          if (err) { console.log('cache save failed:', err.message); }
          done();
        }
      )
    })
    .catch(function (err) {
      // a failed fetch doesn't crash the app, logs message and continues
      console.log('market fetch failed:', err.message);
      done();
    })
}

// function to refresh the watchlist, one card at. atime
function refreshWatchlist(index) {
  if (index >= watchlist.length) {
    console.log('market refresh done')
    return
  }
  fetchAndSaveCards(watchlist[index], function () {
    refreshWatchlist(index + 1)
  })
}

//function for daily run, refresh only if the newest price fetched is more than 24 hours old (or none there)
function refreshIfOld() {
  MarketPrice.findOne({})
    .sort({ fetchedAt: -1 })
    .exec(function (err, newest) {
      if (err) {
        console.log('cache check failed:', err.message);
        return;
      }
      let oneDay = 24 * 60 * 60 * 1000;
      if (!newest || (new Date() - newest.fetchedAt) > oneDay) {
        refreshWatchlist(0);
      }
    })
}


// need the conversation for ObjectId to update and delete routes
module.exports = function (app, passport, db) {

  // normal routes ===============================================================

  // show the home page (will also have our login links)
  app.get('/', function (req, res) {
    res.render('index.ejs');
  });

  // COLLECTION SECTION =========================
  app.get('/profile', isLoggedIn, function (req, res) {
    console.log('filtering by user:', req.user._id)
    //get the array of your own card collection in order of when you got it
    db.collection('cards').find({ userId: req.user._id }).sort({ _id: -1 }).toArray((err, cards) => {
      if (err) return console.log(err)
      //get the total value of your collection
      let totalValue = 0
      cards.forEach(function (c) {
        totalValue += c.pricePaid
      });

      // top 5 cards in collection sorted by price paid, for 
      //slice before sorting so whole list isn't reordered but our copy is
      let cardsCopy = cards.slice()
      //sort by the highest price paid
      //if b is more expensive than a, then b ends up going first
      cardsCopy.sort(function (a, b) {
        return (b.pricePaid || 0) - (a.pricePaid || 0)
      })
      let topCards = cardsCopy.slice(0, 5)
      //check to see if the current card data is old. if so refresh
      refreshIfOld()

      // binder should have 9 slots per page then move on to another page. comes from the web address (profile?page=2)
      //if no page number then start at 1
      let page = Number(req.query.page) || 1
      let perPage = 9
      let start = (page - 1) * perPage
      // take 9 cards out of the entire list for the first page
      let pageCards = cards.slice(start, start + perPage)
      // math for number of pages. determined by number of cards owned
      let totalPages = Math.ceil(cards.length / perPage)

      //same idea as top 5 for users but by company (Topps, Panini, etc). filter to one company, sort by price then take the top 3
      function topForCompany(list, company, howMany) {
        let companyCards = list.filter(function (m) {
          return m.company === company
        })
        companyCards.sort(function (a, b) {
          return (b.marketPrice || 0) - (a.marketPrice || 0)
        })
        return companyCards.slice(0, howMany)
      }

      //read the cached prices, group by company, take the top 3 then render the page
      MarketPrice.find({}).exec(function (err, market) {
        if (err) {
          market = []
        }
        let marketByCompany = {};
        ['Fleer', 'Topps', 'Panini'].forEach(function (company) {
          marketByCompany[company] = topForCompany(market, company, 3)
        })
        res.render('profile.ejs', {
          user: req.user,
          cards: cards,
          totalValue: totalValue,
          topCards: topCards,
          marketByCompany: marketByCompany,
          pageCards: pageCards,
          page: page,
          totalPages: totalPages
        })
      })
    })
  });

  // LOGOUT ==============================
  app.get('/logout', function (req, res) {
    req.logout(() => {
      console.log('User has logged out!')
    });
    res.redirect('/');
  });

  // card routes ===============================================================
  // to add a card to the collection
  app.post('/cards', (req, res) => {
    db.collection('cards').insertOne({
      player: req.body.player,
      company: req.body.company,
      cardType: req.body.cardType,
      year: Number(req.body.year),
      set: req.body.set,
      parallel: req.body.parallel,
      grade: req.body.grade,
      pricePaid: Number(req.body.pricePaid),
      userId: req.user._id
    }, (err, result) => {
      if (err) return console.log(err)
      console.log('saved to database')
      res.redirect('/profile')
    })
  })


  app.delete('/cards', (req, res) => {
    db.collection('cards').findOneAndDelete(
      {
        //delete by objectId to get rid of specific 
        _id: ObjectId(req.body.id),
        userId: req.user._id
      }, (err, result) => {
        if (err) return res.send(err)
        res.send('Card sold/deleted!')
      })
  })

  app.put('/cards', (req, res) => {
    // only update the entries the user actually sent
    let updates = {}
    //if there is a new grade on the card replace it with that new grade
    if (req.body.grade) {
      updates.grade = req.body.grade
    }
    // same with the price
    if (req.body.price) {
      updates.pricePaid = Number(req.body.price)
    }
    // if no updates then keep things the same
    if (Object.keys(updates).length === 0) {
      return res.send('Nothing to update!')
    }
    db.collection('cards').findOneAndUpdate(
      {
        _id: ObjectId(req.body.id),
        userId: req.user._id
      },
      {
        $set: updates
      }, (err, result) => {
        if (err) return res.send(err)
        res.send('Card updated!')
      }
    )
  })

  // =============================================================================
  // AUTHENTICATE (FIRST LOGIN) ==================================================
  // =============================================================================

  // locally --------------------------------
  // LOGIN ===============================
  // show the login form
  app.get('/login', function (req, res) {
    res.render('login.ejs', { message: req.flash('loginMessage') });
  });

  // process the login form
  app.post('/login', passport.authenticate('local-login', {
    successRedirect: '/profile', // redirect to the secure profile section
    failureRedirect: '/login', // redirect back to the signup page if there is an error
    failureFlash: true // allow flash messages
  }));

  // SIGNUP =================================
  // show the signup form
  app.get('/signup', function (req, res) {
    res.render('signup.ejs', { message: req.flash('signupMessage') });
  });

  // process the signup form
  app.post('/signup', passport.authenticate('local-signup', {
    successRedirect: '/profile', // redirect to the secure profile section
    failureRedirect: '/signup', // redirect back to the signup page if there is an error
    failureFlash: true // allow flash messages
  }));

  // =============================================================================
  // UNLINK ACCOUNTS =============================================================
  // =============================================================================
  // used to unlink accounts. for social accounts, just remove the token
  // for local account, remove email and password
  // user account will stay active in case they want to reconnect in the future

  // local -----------------------------------
  app.get('/unlink/local', isLoggedIn, function (req, res) {
    var user = req.user;
    user.local.email = undefined;
    user.local.password = undefined;
    user.save(function (err) {
      res.redirect('/profile');
    });
  });
};

// route middleware to ensure user is logged in
function isLoggedIn(req, res, next) {
  if (req.isAuthenticated())
    return next();

  res.redirect('/');
}



