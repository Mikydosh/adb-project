
// ============= CONFIGURATION =============
// 1. Load the libraries we installed with npm
const express = require("express");
const { MongoClient } = require("mongodb");
const path = require("path");

// 2. Create the API application
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "client"))); // serve the client files from the client folder
const PORT = process.env.PORT || 3000;

// 3. Prepare the connection to MongoDB Atlas
if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Start with: node --env-file=.env server.js");
    process.exit(1);
}
// The connection itself is opened in start() at the bottom of this file
const client = new MongoClient(process.env.MONGODB_URI);
// db is filled in start() once the connection works
let db;


// ============= HOME =============
// Test endpoint from the first tutorial. express.static (above) serves client/index.html for "/" first,
// so in the browser "/" shows the client, not this text.
app.get("/", (req, res) => {
    res.send("My API is running!");
});


// ============= HOW EVERY ENDPOINT WORKS =============
// 1. Read and validate the input (bad input -> 400)
// 2. Run the MongoDB operation (find, insert, update, delete)
// 3. Nothing found -> 404
// 4. Success -> 200 (read, update, delete) or 201 (created) with a JSON answer
// 5. Unexpected error (for example the database is down) -> 500, logged with console.error
// An id in the address is text, so it is converted with Number() and checked with Number.isInteger().


// ================== [GET] ==================
// --------- BEERS ---------
// GET /beers: return all documents from the beers collection
app.get("/beers", async (req, res) => {
    try {
        // find() without a filter returns every document of the collection
        const beers = await db.collection("beers").find().toArray();
        res.status(200).json(beers);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not read beers from the database" });
    }
});


app.get("/beers/strong", async (req, res) => {
    try {
        // Convert query parameter to a number
        const minabv = Number(req.query.minabv);

        // Validate the number
        if ( req.query.minabv === undefined || !Number.isFinite(minabv) || minabv < 0 || minabv > 100) {
            return res.status(400).json({
                error: "Give a minimum ABV, for example /beers/strong?minabv=5.5"
            });
        }

        // Find beers with ABV greater than or equal to the specified value
        const beers = await db.collection("beers").find({ abv: { $gte: minabv } }).sort({ abv: -1, name: -1 }).toArray();
        
        res.status(200).json(beers);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Could not search the beers"
        });
    }
});



// GET /beers/search?query=...: search beers with the text index
app.get("/beers/search", async (req, res) => {
    try {
        // The search term comes from the address: /beers/search?query=ipa
        const query = req.query.query;
        if (typeof query !== "string" || query.trim() === "") {
            return res.status(400).json({ error: "Give a search term, for example /beers/search?query=ipa" });
        }
        // $text uses the text index (name, style, description); the score says how well a beer matches,
        // and the best matches come first
        const beers = await db.collection("beers")
            .find({ $text: { $search: query } }, { projection: { score: { $meta: "textScore" } } })
            .sort({ score: { $meta: "textScore" } })
            .toArray();
        res.status(200).json(beers);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not search the beers" });
    }
});


// GET /beers/:id: return ONE beer by its beer_id
app.get("/beers/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: "Beer ID must be a whole number" });
        }
        // findOne returns the first matching document, or null when there is none
        const beer = await db.collection("beers").findOne({ beer_id: id });
        if (!beer) {
            return res.status(404).json({ error: `Beer ${id} not found` });
        }
        res.status(200).json(beer);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not read the beer from the database" });
    }
});


// --------- BREWERIES ---------
// GET /breweries: return all documents from the breweries collection
app.get("/breweries", async (req, res) => {
    try {
        const breweries = await db.collection("breweries").find().toArray();
        res.status(200).json(breweries);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not read breweries from the database" });
    }
});

// GET /breweries/:id: return ONE brewery by its brewery_id
app.get("/breweries/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: "Brewery ID must be a whole number" });
        }
        // The same as for beers, now in the breweries collection
        const brewery = await db.collection("breweries").findOne({ brewery_id: id });
        if (!brewery) {
            return res.status(404).json({ error: `Brewery ${id} not found` });
        }
        res.status(200).json(brewery);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not read the brewery from the database" });
    }
});

app.get("/breweries/:id/beers", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: "Brewery ID must be a whole number" });
        }
        // The same as for beers, now in the breweries collection
        const brewery = await db.collection("breweries").findOne({ brewery_id: id });
        if (!brewery) {
            return res.status(404).json({ error: `Brewery ${id} not found` });
        }
        //res.status(200).json(brewery);

        const beers = await db.collection("beers").find({ brewery_id: brewery.brewery_id }).sort({name: 1}).toArray();
        res.status(200).json(beers);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not read the brewery from the database" });
    }
});


app.get("/countries/:id/beers", async (req, res) => {
    try {
        const id = req.params.id;

        const breweries = await db.collection("breweries").aggregate([
            // Choose only breweries from the given country
            { $match: { country: id } },

            // Join with the beers collection to count how many beers each brewery has
            { $lookup: { from: "beers", localField: "brewery_id", foreignField: "brewery_id", as: "beers"} },

            // Choose only the brewery name and the count of beers
            { $project: { _id: 0, beers: { $size: "$beers" }, name: 1 } },

            // Sort by the count of beers in descending order
            // and then by the brewery name in ascending order
            { $sort: { beers: -1, name: 1 } }
        ]).toArray();

        res.status(200).json(breweries);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Could not read the brewery from the database"
        });
    }
});



// --------- STATS ---------
// GET /stats: summary numbers for the Statistics page (aggregation pipelines)
app.get("/stats", async (req, res) => {
    try {
        // 1. numbers for the whole beers collection
        const overall = await db.collection("beers").aggregate([
            // strongest beer first (on equal ABV alphabetically), so $first picks it
            { $sort: { abv: -1, name: 1 } },
            // one group for all beers: count, average ABV and the first (= strongest) beer
            { $group: { _id: null, beers: { $sum: 1 }, avgAbv: { $avg: "$abv" }, maxAbv: { $first: "$abv" }, maxAbvName: { $first: "$name" } } },
            { $project: { _id: 0, beers: 1, maxAbv: 1, maxAbvName: 1, avgAbv: { $round: ["$avgAbv", 1] } } }
        ]).toArray();

        // 2. number of beers per style
        const byStyle = await db.collection("beers").aggregate([
            // one group per style
            { $group: { _id: "$style", beers: { $sum: 1 } } },
            { $sort: { beers: -1, _id: 1 } },
            { $project: { _id: 0, style: "$_id", beers: 1 } }
        ]).toArray();

        // 3. number of beers per brewery ($lookup from breweries, so a brewery without beers shows 0)
        const byBrewery = await db.collection("breweries").aggregate([
            { $lookup: { from: "beers", localField: "brewery_id", foreignField: "brewery_id", as: "beers" } },
            { $project: { _id: 0, name: 1, beers: { $size: "$beers" } } },
            { $sort: { beers: -1, name: 1 } }
        ]).toArray();

        // One answer for the whole page; overall.breweries is the number of breweries
        res.status(200).json({
            overall: { ...(overall[0] || { beers: 0 }), breweries: byBrewery.length },
            byStyle: byStyle,
            byBrewery: byBrewery
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not compute the statistics" });
    }
});


// ================== [POST] ==================
// POST /beers: add a new beer
app.post("/beers", async (req, res) => {
    try {
        const body = req.body || {};

        // A: validate the body
        const errors = [];
        if (!Number.isInteger(body.beer_id)) {
            errors.push("beer_id is required and must be a whole number");
        }
        if (typeof body.name !== "string" || body.name.trim() === "") {
            errors.push("name is required and must be text");
        }
        if (!Number.isInteger(body.plato) || body.plato < 0 || body.plato > 40) {
            errors.push("plato is required and must be a whole number from 0 to 40");
        }
        if (typeof body.style !== "string" || body.style.trim() === "") {
            errors.push("style is required and must be text");
        }
        if (typeof body.abv !== "number" || body.abv < 0 || body.abv > 100) {
            errors.push("abv is required and must be a number from 0 to 100");
        }
        if (!Number.isInteger(body.brewery_id)) {
            errors.push("brewery_id is required and must be a whole number");
        }
        if (errors.length > 0) {
            return res.status(400).json({ errors: errors });
        }

        // B: no duplicate, brewery must exist, build the document
        const existing = await db.collection("beers").findOne({ beer_id: body.beer_id });
        if (existing) {
            return res.status(409).json({ error: `Beer ${body.beer_id} already exists` });
        }
        const brewery = await db.collection("breweries").findOne({ brewery_id: body.brewery_id });
        if (!brewery) {
            return res.status(400).json({ errors: [`brewery_id ${body.brewery_id} does not exist`] });
        }

        // C: build the new beer document
        const newBeer = {
            beer_id: body.beer_id,
            name: body.name,
            plato: body.plato,
            style: body.style,
            abv: body.abv,
            description: body.description || "",
            brewery_id: body.brewery_id
        };

        // D: insert it and send it back
        await db.collection("beers").insertOne(newBeer);
        res.status(201).json(newBeer);
    } catch (error) {
        // 11000 = duplicate key: the unique index on beer_id rejected the insert
        // (safety net for two requests at the same time, or beers added outside the API)
        if (error.code === 11000) {
            return res.status(409).json({ error: `Beer ${req.body.beer_id} already exists` });
        }

        console.error(error);
        res.status(500).json({ error: "Could not add the beer" });
    }
});


// ================== [PUT] ==================
// PUT /beers/:id: change an existing beer
app.put("/beers/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: "Beer ID must be a whole number" });
        }
        const body = req.body || {};

        // A: check only the fields the client sent
        const errors = [];
        if (body.name !== undefined && (typeof body.name !== "string" || body.name.trim() === "")) {
            errors.push("name must be text and not empty");
        }
        if (body.style !== undefined && (typeof body.style !== "string" || body.style.trim() === "")) {
            errors.push("style must be text and not empty");
        }
        if (body.plato !== undefined && (!Number.isInteger(body.plato) || body.plato < 0 || body.plato > 40)) {
            errors.push("plato must be a whole number from 0 to 40");
        }
        if (body.abv !== undefined && (typeof body.abv !== "number" || body.abv < 0 || body.abv > 100)) {
            errors.push("abv must be a number from 0 to 100");
        }
        if (body.description !== undefined && typeof body.description !== "string") {
            errors.push("description must be text");
        }
        if (body.brewery_id !== undefined && !Number.isInteger(body.brewery_id)) {
            errors.push("brewery_id must be a whole number");
        }
        if (errors.length > 0) {
            return res.status(400).json({ errors: errors });
        }

        // B: collect the allowed changes (beer_id is never changed)
        const allowed = ["name", "plato", "style", "abv", "description", "brewery_id"];
        const changes = {};
        for (const field of allowed) {
            if (body[field] !== undefined) {
                changes[field] = body[field];
            }
        }
        if (Object.keys(changes).length === 0) {
            return res.status(400).json({ error: "Send at least one field to change: " + allowed.join(", ") });
        }
        if (changes.brewery_id !== undefined) {
            const brewery = await db.collection("breweries").findOne({ brewery_id: changes.brewery_id });
            if (!brewery) {
                return res.status(400).json({ errors: [`brewery_id ${changes.brewery_id} does not exist`] });
            }
        }

        // C: update, then send the beer back as it is now
        // $set changes only the given fields, the other fields stay as they are
        const result = await db.collection("beers").updateOne({ beer_id: id }, { $set: changes });
        if (result.matchedCount === 0) {
            return res.status(404).json({ error: `Beer ${id} not found` });
        }
        const beer = await db.collection("beers").findOne({ beer_id: id });
        res.status(200).json(beer);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not change the beer" });
    }
});


// ================== [DELETE] ==================
// DELETE /beers/:id: delete one beer
app.delete("/beers/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: "Beer ID must be a whole number" });
        }
        // deleteOne removes the first match; deletedCount tells us whether anything was deleted
        const result = await db.collection("beers").deleteOne({ beer_id: id });
        if (result.deletedCount === 0) {
            return res.status(404).json({ error: `Beer ${id} not found` });
        }
        res.status(200).json({ message: `Beer ${id} deleted` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not delete the beer" });
    }
});


// ============= START THE API =============
// Connect to Atlas first, then start the API
async function start() {
    await client.connect();
    // Choose the database from .env; collections are then used as db.collection("name")
    db = client.db(process.env.DB_NAME);
    console.log("Connected to MongoDB Atlas");
    // listen = start accepting HTTP requests on the port
    app.listen(PORT, (error) => {
        if (error) {
            console.error("Could not start the API:", error.message);
            process.exit(1);
        }
        console.log(`API running at http://localhost:${PORT}`);
    });
}
start().catch((error) => {
    console.error("Could not connect to MongoDB:", error.message);
    process.exit(1);
});