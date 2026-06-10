const { MongoClient } = require('mongodb');

async function main() {
  const uri = "mongodb://127.0.0.1:27017/hotel_table";
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const database = client.db("hotel_table");
    const restaurants = database.collection("restaurants");

    const result = await restaurants.updateMany(
      { primaryColor: "#c9a84c" },
      { $set: { primaryColor: "#10b981" } }
    );

    console.log(`Updated ${result.modifiedCount} restaurants.`);
  } finally {
    await client.close();
  }
}

main().catch(console.error);
