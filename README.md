# Food diary data

Food lists for the Food Diary app. Every Monday, a [GitHub Action](.github/workflows/update.yml) downloads the full Open Food Facts list, splits it into one small file per country, and publishes the files as a [release](../../releases/latest). The app downloads only the countries chosen in its settings.

- **`index.json`** lists every file, with its size, date and checksum.
- **`<country>.db`** is a SQLite database of products sold there. Countries with fewer than 300 usable products are left out.
- **`foods.json`** is the list of basic ingredients. To change it, edit `foods/foods.json` and raise its `version`.

Products are left out if they have no name, calories or valid barcode, or if their numbers are impossible. Names, brands and pack sizes are tidied by `names.mjs`: capitals, weights in names, and one spelling per brand.

`repair.mjs` then corrects what's plainly wrong, going by the rest of the list: misspelt brands and words, a company's name in front of its brand (kept in the `maker` column, so it can be searched), the food typed in the brand box, and prices in names. Products are dropped if they're named only after a shop or company, or if the name is a jumble read off a photo of the packet. No nutrient is ever changed by this.

Never remove a food's code from `foods/foods.json`: recipes on people's phones refer to it.

To run it yourself, start **Update food data** from the Actions tab, or:

```sh
curl -L https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz | gunzip | node build.mjs
node --test
```

## Licences

- Products: contains data from [Open Food Facts](https://openfoodfacts.org), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The country files are under the same licence.
- Ingredients: McCance and Widdowson's The Composition of Foods Integrated Dataset 2021, Public Health England. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
