# 🍺 Beer Catalog

Beer catalog with a REST API, a web client and a MongoDB Atlas database. Semester project for Advanced Database Systems (UTB FAI Zlín).

## 👤 Student and project

| | |
|---|---|
| Student | Michal Dolanský |
| Student ID | A26338 |
| Project | Beer Catalog |
| Course | Advanced Database Systems |

**Description.** The application manages a catalog of beers and their breweries. Users can browse and search beers, open a beer together with its brewery, add, edit and delete beers, and see simple statistics. The client talks only to the REST API, never directly to the database.

## 🗂️ Project structure

```
beer-catalog/
├── backend/                 REST API (Node.js + Express)
│   ├── server.js            all endpoints, connection to MongoDB Atlas, serves the client files
│   ├── package.json         dependencies (express, mongodb) and project info
│   ├── package-lock.json    exact dependency versions used by npm install
│   └── .env.example         names of the environment variables (copy to .env)
├── client/                  web client (HTML + Bootstrap + JavaScript)
│   ├── index.html           Home: beer list, search, New beer, Statistics
│   ├── details.html         Details: one beer with its brewery, Edit, Delete
│   ├── form.html            New / Edit: one form for both
│   ├── stats.html           Statistics: numbers and bars computed by the API
│   ├── style.css            custom styles on top of Bootstrap
│   └── img/                 logo and favicon (hop.svg), screenshots/ used in this README
├── database/                data and indexes for MongoDB Atlas
│   ├── beers.json           export of the beers collection (30 documents)
│   ├── breweries.json       export of the breweries collection (14 documents)
│   └── indexes.txt          commands that create the indexes
└── README.md                project documentation (this file)
```

Not part of the repository: `backend/.env` (database password) and `backend/node_modules/` (created by `npm install`).

## 🛠️ Technology stack

- Database: MongoDB Atlas
- Backend: Node.js, Express 5, MongoDB Node.js driver
- Client: HTML, JavaScript (`fetch`), Bootstrap 5.3
- API testing: Thunder Client

## 🛢 Data model

Two collections linked by `brewery_id`.

**beers** (Collection A, main)

| Field | Description |
|---|---|
| `beer_id` | Unique beer ID (used in the API URLs) |
| `name` | Beer name |
| `style` | Beer style |
| `abv` | Alcohol by volume (%) |
| `plato` | Original gravity in degrees Plato (whole number) |
| `description` | Short description |
| `brewery_id` | Reference to `breweries.brewery_id` |

**breweries** (Collection B, related)

| Field | Description |
|---|---|
| `brewery_id` | Unique brewery ID |
| `name` | Brewery name |
| `city` | City |
| `country` | Country |
| `founded_year` | Year the brewery was founded |
| `website` | Official website of the brewery |

**Relationship:** `beers.brewery_id` → `breweries.brewery_id` (many beers belong to one brewery). Home and Details show the brewery of a beer; the API checks that the brewery exists when a beer is saved.

The collections contain 30 beers and 14 breweries (see `database/`).

**Unique indexes:** `beers.beer_id` and `breweries.brewery_id` are unique, so MongoDB rejects a duplicate ID (the API returns `409`). The commands are in `database/indexes.txt`.

## 🔍 Text index

| | |
|---|---|
| Collection | `beers` |
| Indexed fields | `name`, `style`, `description` |
| Command | `db.beers.createIndex({ name: "text", style: "text", description: "text" })` |
| Search query | `{ $text: { $search: query } }`, results sorted by `textScore` |
| Endpoint | `GET /beers/search?query=ipa` |

The search endpoint passes `query` to `$text` / `$search`, which uses the text index. Search is case-insensitive; an empty `query` returns `400`, no match returns an empty list. The index commands are stored in `database/indexes.txt`.

## 📡 API endpoints

Base URL: `http://localhost:3000`

| Method | URL | Description |
|---|---|---|
| GET | `/beers` | All beers |
| GET | `/beers/search?query=` | Text search in beers (uses the text index) |
| GET | `/beers/:id` | One beer by `beer_id` |
| GET | `/breweries` | All breweries |
| GET | `/breweries/:id` | One brewery by `brewery_id` |
| GET | `/stats` | Statistics computed with aggregation pipelines |
| POST | `/beers` | Add a new beer |
| PUT | `/beers/:id` | Edit a beer |
| DELETE | `/beers/:id` | Delete a beer |

Status codes:

- `200` OK
- `201` created
- `400` invalid input
- `404` not found
- `409` duplicate `beer_id`
- `500` server error

### Add a beer

`POST /beers` with a JSON body:

```json
{
  "beer_id": 31,
  "name": "Example Lager",
  "style": "Lager",
  "abv": 4.8,
  "plato": 12,
  "description": "Optional text",
  "brewery_id": 1
}
```

- **Required:** `beer_id` (whole number, unique), `name`, `style`, `abv` (0–100), `plato` (whole number 0–40), `brewery_id` (existing brewery)
- **Optional:** `description`

Returns `201` with the new beer, `400` with a list of errors, or `409` for a duplicate `beer_id`.

### Edit a beer

`PUT /beers/:id` with a JSON body containing only the fields to change, for example `{ "abv": 5.2 }`.

- **Allowed:** `name`, `style`, `abv`, `plato`, `description`, `brewery_id`
- **Cannot be changed:** `beer_id`

Returns the updated beer, `404` if the beer does not exist, or `400` for invalid input.

### Delete a beer

`DELETE /beers/:id` has no body. Returns `200` with a message, or `404` if the beer does not exist.

### Statistics

`GET /stats` returns the numbers shown on the Statistics page:

```json
{
  "overall": { "beers": 30, "avgAbv": 5, "maxAbv": 7, "maxAbvName": "Example IPA", "breweries": 14 },
  "byStyle": [ { "style": "Lager", "beers": 9 } ],
  "byBrewery": [ { "name": "Example Brewery", "beers": 5 } ]
}
```

The values are computed in MongoDB with `$group`, `$sort`, `$project` and `$lookup`. A brewery without beers is listed with `0`.

## 🖥️ Client

The client lives in `client/` and is served by the backend. Every page loads its data with `fetch()` from the REST API; no page connects to MongoDB.

| Screen | File | API calls |
|---|---|---|
| Home | `index.html` | `GET /breweries` (names for the table), `GET /beers`, `GET /beers/search?query=` |
| Details | `details.html` | `GET /beers/:id`, `GET /breweries/:id`, `DELETE /beers/:id` |
| New / Edit | `form.html` | `GET /breweries` (dropdown), `GET /beers/:id` (Edit), `POST /beers`, `PUT /beers/:id` |
| Statistics | `stats.html` | `GET /stats` |

- **Home:** all beers when the page opens, search through the API, **Show all** clears the search, a click on a beer name opens its Details, **New beer** opens the form, **Statistics** opens the statistics.
- **Details:** the beer and the related brewery (found through `brewery_id`), **Edit** opens the form, **Delete** asks for confirmation.
- **New / Edit:** one form for both; the brewery is chosen by name from a dropdown, `beer_id` is locked when editing, and error messages from the API are shown above the form.
- After a successful save or delete the client returns to Home, which loads the latest data.
- If the API is not running, each page shows a message instead of failing silently.

### Screenshots

| Home | Details |
|---|---|
| ![Home](client/img/screenshots/home.png) | ![Details](client/img/screenshots/detail.png) |
| **Edit** | **Statistics** |
| ![Edit](client/img/screenshots/form.png) | ![Statistics](client/img/screenshots/stats.png) |

## ▶️ How to run

**Requirements:** Git, Node.js 20.6 or newer, a MongoDB Atlas cluster and an internet connection (Bootstrap is loaded from a CDN).

1. Clone the repository and open it:
   ```
   git clone https://github.com/Mikydosh/adb-project.git
   cd adb-project
   ```
2. In Atlas, import `database/beers.json` into a collection `beers` and `database/breweries.json` into a collection `breweries` (for example in MongoDB Compass: **Add Data** → **Import JSON file**), then create the indexes from `database/indexes.txt`.
3. In Atlas → **Network Access**, add your current IP address.
4. Copy `backend/.env.example` to `backend/.env` and fill in `MONGODB_URI` (Atlas → Connect → Drivers) and `DB_NAME`.

   ⚠️ The `.env` file contains the database password. Never commit or share it.
5. Install the dependencies:
   ```
   npm install --prefix backend
   ```
6. Start the backend from the main project folder:
   ```
   node --env-file=backend/.env backend/server.js
   ```
   The terminal should print `Connected to MongoDB Atlas` and `API running at http://localhost:3000`.
7. Open **http://localhost:3000** in the browser (the backend serves the `client/` folder, so opening `client/index.html` from the disk does not work).
