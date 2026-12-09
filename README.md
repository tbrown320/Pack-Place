# Pack Place

A personal collection tracker for NBA trading cards. Sign up, add your cards, and watch your collection — and its total value — grow.

Built as a fellowship demo day project.

## Live Link - https://pack-place.onrender.com/

## Features

- **User accounts** - sign up, log in, and log out with Passport local auth.
  Each user only sees their own cards.
- **Add a card** - player, company (Panini, Topps, Upper Deck, Fleer, Bowman, SkyBox, Leaf, Pacific, Other), type (Base Rookie, Autograph, Relic, Insert, and more), year, set, grade, and price paid.
- **Virtual binder** - cards sit in 9-pocket pages. Click a card to spotlight it, edit its grade or price, or delete it.
- **Search** - find cards by player, company, set, type, or year.
- **Real card photos** - fetched from SportsCardsPro and cached for a day.
- **Ticker** - your Top 5 cards by price paid, plus the Top 3 market prices per company (Fleer, Topps, Panini) from a 9-card watchlist.
- **Collection dashboard** - card count and total value.

## Tech stack

- Node.js + Express
- EJS templates + Bootstrap
- MongoDB (native driver) with Mongoose
- Passport for authentication

## Getting started

1. Install dependencies:
   ```
   npm install
   ```
2. Set your database connection in `config/database.js` (database name: `cards`) and your session secret in `.env`.
3. Start the server:
   ```
   node server.js
   ```
4. Open http://localhost:8081, sign up, and add your first card.
