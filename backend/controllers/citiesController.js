const City = require("../models/City");

exports.list = async (req, res) => {
    const cities = await City.find().select("_id name code").sort({ name: 1 }).lean();
    res.json({ data: cities });
};
