const ObjectId = require('mongodb').ObjectId
const CardPhoto = require('../models/CardPhoto');
const MarketPrice = require('../models/MarketPrice');
const PlayerStat = require('../models/PlayerStat');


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


// every call to the card API goes through here.
// gives up after 5 seconds so a slow or down API can never freeze a page,
// and never throws: on any problem it resolves to null
// if the API just failed, skip it for 2 minutes so pages stay fast while it's down
let apiDownUntil = 0

function searchCardApi(body) {
  if (typeof fetch !== 'function' || !process.env.REEF_API_KEY || Date.now() < apiDownUntil) {
    return Promise.resolve(null);
  }
  return fetch('https://api.reefapi.com/sportscardspro/v1/search', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.REEF_API_KEY,
      'content-type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
  })
    .then(function (res) {
      return res.json();
    })
    .catch(function (err) {
      console.log('card API call failed:', err.message);
      apiDownUntil = Date.now() + 2 * 60 * 1000;
      return null;
    })
}

function fetchAndSaveCards(item, done) {
  searchCardApi({
    query: item.query,
    sport: 'basketball-cards',
    exclude_variants: true
  })
    .then(function (result) {
      // the API returns data as an object with a rows list inside it,
      // not a list itself — so take the first row from rows
      let data = result && result.data;
      let rows = data && (data.rows || data);
      if (!result || !result.ok || !Array.isArray(rows) || rows.length === 0) {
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

//function to lookup photos for each card or null when there is no match/photo
function fetchPhotoForCard(card) {
  // buildQuery skips blank parts, so a card with no set doesn't search for "undefined"
  let query = buildQuery(card);
  return searchCardApi({
    query: query,
    sport: 'basketball-cards'
  }).then(function (result) {
    // if no rows or first row has no image: no photo will be displayed
    // undefined = the API couldn't be reached (try again later), null = no photo for this card
    if (!result) {
      return undefined
    }
    let rows = result.data && result.data.rows;
    if (!result.ok || !Array.isArray(rows) || rows.length === 0 || !rows[0]) {
      return null
    }
    return rows[0].image || null
  }).catch(function (err) {
    // if the API fails, log it, return null and fall back to the card template
    console.log('photo lookup failed for', card.player, err.message)
    return null
  })
}

let balldontlieDownUntil = 0

function balldontlie(path) {
  if (!process.env.BALLDONTLIE_API_KEY || Date.now() < balldontlieDownUntil) {
    return Promise.resolve(null)
  }
  return fetch('https://api.balldontlie.io/nba/v1' + path, {
    headers: {
      'Authorization': process.env.BALLDONTLIE_API_KEY
    },
    signal: AbortSignal.timeout(5000)
  })
    .then(function (res) {
      return res.json()
    })
    .catch(function (err) {
      console.log('balldontlie call failed:', err.message)
      balldontlieDownUntil = Date.now() + 2 * 60 * 1000
      return null
    })
}

// how to find a player name, some players have the same name so we take the first match
function findPlayerId(player) {
  // search by last name
  let parts = String(player || '').trim().split(' ')
  let lastName = parts[parts.length - 1]
  return balldontlie('/players?search=' + encodeURIComponent(lastName))
    .then(function (result) {
      if (!result || !result.data) {
        return null
      }
      let wanted = String(player || '').toLowerCase().trim()
      let found = null
      result.data.forEach(function (p) {
        let full = (p.first_name + ' ' + p.last_name).toLowerCase()
        if (full === wanted) {
          found = p.id
        }
      })
      return found
    })
}

// function to get season stats for a card. returns stats or null when there are no stats
function fetchStatsForCard(card) {
  let player = card.player
  let year = Number(card.year)
  if (!player || !year) {
    return Promise.resolve(null)
  }
  let key = (player + '|' + year).toLowerCase()
  return PlayerStat.findOne({ playerKey: key }).then(function (stored) {
    if (stored && stored.pts !== undefined) {
      return stored
    }
    return findPlayerId(player).then(function (playerId) {
      if (!playerId) {
        return null
      }
      let path = '/season_averages/general?season=' + year + '&season_type=regular&type=base&player_ids[]=' + playerId
      return balldontlie(path).then(function (result) {
        let row = result && result.data && result.data[0]
        if (!row || !row.stats) {
          return null
        }
        //stats are housed under row.stats, and games are called gp
        let s = row.stats
        return PlayerStat.findOneAndUpdate(
          { playerKey: key },
          {
            playerKey: key,
            player: player,
            playerId: playerId,
            year: year,
            pts: s.pts,
            reb: s.reb,
            ast: s.ast,
            stl: s.stl,
            blk: s.blk,
            fgPct: s.fg_pct,
            fg3Pct: s.fg3_pct,
            ftPct: s.ft_pct,
            games: s.gp,
            fetchedAt: new Date()
          },
          {
            upsert: true,
            new: true
          }
        )
      })
    })
  }).catch(function (err) {
    console.log('stat lookup failed for', player, err.message)
    return null
  })
}


//photo key: the same shape as CardPhoto's cardKey, lowercase
function photoKey(card) {
  return (card.player + '|' + card.year + '|' + card.set).toLowerCase()
}

// function to refresh the watchlist, one card at. atime
let refreshRunning = false

function refreshWatchlist(index) {
  if (index >= watchlist.length) {
    console.log('market refresh done')
    refreshRunning = false
    return
  }
  fetchAndSaveCards(watchlist[index], function () {
    refreshWatchlist(index + 1)
  })
}

//function for daily run, refresh only if the newest price fetched is more than 24 hours old (or none there)
function refreshIfOld() {
  // only one refresh at a time, even if the page is reloaded many times
  if (refreshRunning) { return; }
  MarketPrice.findOne({})
    .sort({ fetchedAt: -1 })
    .exec(function (err, newest) {
      if (err) {
        console.log('cache check failed:', err.message);
        return;
      }
      let oneDay = 24 * 60 * 60 * 1000;
      if (refreshRunning) { return; }
      if (!newest || !newest.fetchedAt || (new Date() - newest.fetchedAt) > oneDay) {
        refreshRunning = true;
        refreshWatchlist(0);
      }
    })
}

// turn any value into a safe number (blank or junk becomes 0)
function toNumber(value) {
  let n = Number(value);
  return isFinite(n) ? n : 0;
}

// a card id from the page must be a real Mongo id, or ObjectId() throws
function toCardId(id) {
  if (typeof id !== 'string' || !ObjectId.isValid(id)) { return null; }
  return new ObjectId(id);
}


// need the conversation for ObjectId to update and delete routes
module.exports = function (app, passport, db) {

  // normal routes ===============================================================

  // show the home page (will also have our login links)
  app.get('/', function (req, res) {
    if (req.isAuthenticated()) {
      res.redirect('/profile');
    } else {
      res.redirect('/login');
    }
  });

  // COLLECTION SECTION =========================
  app.get('/profile', isLoggedIn, function (req, res) {
    console.log('filtering by user:', req.user._id)
    //get the array of your own card collection in order of when you got it
    db.collection('cards').find({ userId: req.user._id }).sort({ _id: -1 }).toArray((err, cards) => {
      if (err) {
        // answer the browser instead of leaving the page loading forever
        console.log(err)
        return res.status(500).send('Something went wrong loading your collection. Please refresh.')
      }
      cards = cards || []
      // clean up older cards saved with a blank or bad price so totals never show NaN
      cards.forEach(function (c) {
        c.pricePaid = toNumber(c.pricePaid)
        c.player = c.player ? String(c.player) : 'Unknown player'
        if (!isFinite(Number(c.year)) || c.year === null) { c.year = '' }
      });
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

      //search feature. queries will be turned lowercase to catch any misses.
      //if no search, its an empty string and every card matches
      let q = String(req.query.q || "").toLowerCase()
      // keep only the cards whos player, company, set, type or year contain the word. Original list is never changed.
      let searchedCards = cards.filter(function (card) {
        let searchStack = (card.player + " " + card.company + " " + card.set + " " + card.cardType + " " + card.year).toLowerCase()
        return searchStack.includes(q)
      })


      // binder should have 9 slots per page then move on to another page. comes from the web address (profile?page=2)
      //if no page number then start at 1
      let perPage = 9
      // math for number of pages. determined by number of cards owned
      let totalPages = Math.ceil(searchedCards.length / perPage)
      // keep the page number a whole number between 1 and the last page (?page=-3 or ?page=99 can't break it)
      let page = Math.floor(Number(req.query.page)) || 1
      page = Math.max(1, Math.min(page, Math.max(totalPages, 1)))
      let start = (page - 1) * perPage
      // take 9 cards out of the entire list for the first page





      let pageCards = searchedCards.slice(start, start + perPage)


      // only the 9 cards on this binder page are shown, so only look up their photos
      let photos = {}
      let oneDay = 24 * 60 * 60 * 1000
      let photoJobs = pageCards.map(function (card) {
        return CardPhoto.findOne({ cardKey: photoKey(card) }).then(function (stored) {
          let fresh = stored && stored.fetchedAt && (Date.now() - new Date(stored.fetchedAt).getTime() < oneDay)
          if (fresh) {
            // a fresh empty imageUrl means "we checked today, no photo": don't ask the API again
            if (stored.imageUrl) { photos[card._id] = stored.imageUrl }
            return
          }
          // if no photo or an old one: fetch it an save for the future
          return fetchPhotoForCard(card).then(function (imageUrl) {
            if (imageUrl === undefined) {
              // API was down: don't save anything, try again on a later visit
              return
            }
            if (imageUrl) {
              photos[card._id] = imageUrl;
            }
            return CardPhoto.findOneAndUpdate(
              { cardKey: photoKey(card) },
              {
                cardKey: photoKey(card),
                player: card.player,
                year: card.year,
                set: card.set,
                imageUrl: imageUrl || '',
                fetchedAt: new Date()
              },
              {
                upsert: true,
                new: true
              }
            )
          })
        }).catch(function (err) {
          // one card's photo failing should never break the whole page
          console.log('photo lookup failed:', err.message)
        })
      })

      // only the 9 cards on the page need stats not the whole collection right away
      let stats = {}
      let statJobs = pageCards.map(function (card) {
        return fetchStatsForCard(card).then(function (line) {
          if (line) {
            stats[card._id] = line
          }
        })
      })


      // never wait more than 6 seconds for photos: show the page with whatever is ready
      let photoWait = new Promise(function (resolve) { setTimeout(resolve, 6000) })
      Promise.race([Promise.all(photoJobs.concat(statJobs)), photoWait]).then(function () {
        // the photos map is ready: pass it to the page with the rest
        //read the cached prices, group by company, take the top 3 then render the page
        MarketPrice.find({}).exec(function (err, market) {
          if (err || !market) {
            market = []
          }
          let marketByCompany = {};
          ['Fleer', 'Topps', 'Panini'].forEach(function (company) {
            marketByCompany[company] = topForCompany(market, company, 3)
          })
          // render with a callback so a template error shows a message instead of crashing the server
          res.render('profile.ejs', {
            user: req.user,
            cards: cards,
            totalValue: totalValue,
            topCards: topCards,
            marketByCompany: marketByCompany,
            pageCards: pageCards,
            page: page,
            totalPages: totalPages,
            photos: Object.assign({}, photos),
            stats: Object.assign({}, stats),
            q: String(req.query.q || ""),
          }, function (renderErr, html) {
            if (renderErr) {
              console.log('profile render failed:', renderErr.message)
              return res.status(500).send('Something went wrong loading your collection. Please refresh.')
            }
            res.send(html)
          })
        })
      }).catch(function (err) {
        console.log('profile failed:', err.message)
        res.status(500).send('Something went wrong loading your collection. Please refresh.')
      })



      //same idea as top 5 for users but by company (Topps, Panini, etc). filter to one company, sort by price then take the top 3
      function topForCompany(list, company, howMany) {
        // skip any saved price that isn't a real number so the ticker never shows $NaN
        let companyCards = list.filter(function (m) {
          return m && m.company === company && isFinite(Number(m.marketPrice)) && m.marketPrice !== null
        })
        companyCards.sort(function (a, b) {
          return (b.marketPrice || 0) - (a.marketPrice || 0)
        })
        return companyCards.slice(0, howMany)
      }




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
  app.post('/cards', isLoggedIn, (req, res) => {
    // trim text fields and turn blank/bad numbers into safe values before saving
    let text = function (value) { return value == null ? '' : String(value).trim() }
    let player = text(req.body.player)
    if (!player) {
      return res.redirect('/profile')
    }
    db.collection('cards').insertOne({
      player: player,
      company: text(req.body.company),
      cardType: text(req.body.cardType),
      year: toNumber(req.body.year) || null,
      set: text(req.body.set),
      parallel: text(req.body.parallel),
      grade: text(req.body.grade),
      pricePaid: toNumber(req.body.pricePaid),
      userId: req.user._id
    }, (err, result) => {
      if (err) {
        console.log(err)
        return res.status(500).send('Could not save that card. Please go back and try again.')
      }
      console.log('saved to database')
      res.redirect('/profile')
    })
  })


  app.delete('/cards', isLoggedIn, (req, res) => {
    let cardId = toCardId(req.body.id)
    if (!cardId) {
      return res.status(400).send('That card could not be found.')
    }
    db.collection('cards').findOneAndDelete(
      {
        //delete by objectId to get rid of specific 
        _id: cardId,
        userId: req.user._id
      }, (err, result) => {
        if (err) return res.status(500).send('Could not delete that card.')
        res.send('Card sold/deleted!')
      })
  })

  app.put('/cards', isLoggedIn, (req, res) => {
    let cardId = toCardId(req.body.id)
    if (!cardId) {
      return res.status(400).send('That card could not be found.')
    }
    // only update the entries the user actually sent
    let updates = {}
    //if there is a new grade on the card replace it with that new grade
    if (req.body.grade) {
      updates.grade = String(req.body.grade).trim()
    }
    // same with the price (ignore anything that isn't a real number)
    if (req.body.price !== undefined && req.body.price !== '' && isFinite(Number(req.body.price))) {
      updates.pricePaid = Number(req.body.price)
    }
    // if no updates then keep things the same
    if (Object.keys(updates).length === 0) {
      return res.send('Nothing to update!')
    }
    db.collection('cards').findOneAndUpdate(
      {
        _id: cardId,
        userId: req.user._id
      },
      {
        $set: updates
      }, (err, result) => {
        if (err) return res.status(500).send('Could not update that card.')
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

  // last safety net: any error a route didn't handle shows a friendly message
  // instead of a stack trace, and the server keeps running
  app.use(function (err, req, res, next) {
    console.log('request failed:', req.method, req.url, err && err.message)
    if (res.headersSent) { return next(err) }
    res.status(500).send('Something went wrong. Please go back and try again.')
  });

};

// route middleware to ensure user is logged in
function isLoggedIn(req, res, next) {
  if (req.isAuthenticated())
    return next();

  res.redirect('/login');
}



