# Darsh practice catalogue

The normal shop Products, Inventory, doctor Browse and public catalogue now show 1,000 training items alongside shop products. Use Shop in Products or Show shop stock only in Inventory to hide them. Training rows are read-only. They use synthetic prices, stock, category-based descriptions and linked thumbnails. Only the separate practice cart accepts samples. They do not affect the database, invoices, stock valuation or payments.

The 1,000 rows in Backend/src/site-content/samples.generated.ts were selected from the larger fixture after checking that the thumbnail links returned decodable images. The same SKU, price and quantity are used in both views.

Open [the homepage in practice mode](https://darsh-dental-depot.gsmit5605.workers.dev/?trial=1) or [all practice items](https://darsh-dental-depot.gsmit5605.workers.dev/products?trial=1). Use **Exit trial** to return to live stock. The practice cart has its own **Clear practice cart** button. Practice is available to anyone with the link. Keep private data out of this fixture.

The trial shows 2,000 entries, 54 brands and 19 approximate categories. Product identifiers and linked thumbnail paths come from the [DentalKart public product index](https://www.dentalkart.com/sitemap.xml) used on 16 December 2026. The browser requests visible practice thumbnails from DentalKart. External images can expire or fail. Prices, stock and SKUs are synthetic. Categories were inferred from names. No descriptions, ratings or customer records were imported. Use this fixture for browsing tests only. Keep it separate from sales, advertising and inventory. See [DentalKart’s terms](https://www.dentalkart.com/terms-and-conditions).

## Switch off the trial

Set `DARSH_TRIAL_CATALOGUE=off` on both deployments and redeploy. This removes all training listings from the default pages, hides the link and causes the server to ignore the trial parameter. To remove the static sample data from the deployment as well, remove the samples module and its generated rows and imports, delete `Frontend/public/site/assets/js/trial-products.js` and retire its fixture tests in the same change. No Supabase rows need to be deleted. The live shop updates from the owner's product listings.

## Check the catalogue

1. Open the trial, use **View all** under categories, then open a category. Choose a brand and use the stock and price filters.
2. Check page 84 of the unfiltered catalogue. It should contain the last eight products. A results page holds at most 24 cards.
3. Add an available item to the practice cart. It cannot be submitted. Exit the trial and check that the live cart is unchanged.
4. Run `npm test` for the catalogue and isolation checks.

This exercises storefront search, filtering, rendering, page navigation and cart interactions. It does not populate the Supabase products table or measure database concurrency, checkout throughput or payment processing.
