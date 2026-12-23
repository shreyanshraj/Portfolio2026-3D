---
project: cab
slug: cab-trajectory-visualization
published: true
role: Trajectory map, in a team of four
summary: A dashboard for 744K Chicago cab trips, with trip routes drawn on real roads, pickup hot spots, and traffic speed by hour of day.
---

## Problem and constraints

The data was Chicago taxi trips from January and February 2024: 744,184 records, each with start
and end times, trip length in seconds and miles, the fare, and the pickup and dropoff locations.
The goal was a dashboard where you pick a date and time range and see where cabs went, where demand
was highest, and how traffic speed changed through the day.

It was a team project for a Data Visualization course at Arizona State University. I was responsible for mapping the trajectories, which is the part this
write-up goes into most.

The main constraint was in the data itself. A trip has only its pickup and dropoff points, and
those are area centroids rather than exact addresses. There is no GPS trace of the route the cab
actually drove. Drawing routes anyway meant leaning on Google's Directions API, and its rate limit
became the main technical limit.

## Architecture

There are two halves: a Pandas notebook that prepares the data, and a static web page that shows it.

The notebook parses the trip timestamps, keeps the trips from 14 to 28 February (193,859 of them),
and adds the start and end hour of each trip. Its output is a handful of CSV files that the page
loads directly:

- pickups per location per hour: about 20,000 rows that add up to all 193,859 trips, for the
  pickup map
- predicted pickups for the top locations on each day, for the prediction map
- a sample of 1,000 trips, for the trajectories, the top roads, the speed heat map and the ride list

The page is plain HTML, CSS and JavaScript with D3.js, Google Maps and Leaflet, and has no server.
A control panel sets the date and time range, and every view redraws from it:

- **Cab trajectories** on Google Maps
- **Top 10 pickup locations** for the range, on a Leaflet map
- **Predicted top 10 pickup locations** for one of the next three days, chosen with a slider
- **Top 10 roads**, as a bar graph
- **A radial heat map** of trips by hour of day and speed band (0–9 km/h, 10–19 km/h and so on)
- **A list of the rides** in the chosen interval

## Decisions and trade-offs

### Aggregate in Pandas, not in the browser

The pickup map covers all 193,859 trips without loading them. It reads the per-location, per-hour
counts the notebook prepared, about 20,000 rows, and sums only the chosen range with D3's
`rollups`. The views that need individual trips work from a 1,000-trip sample instead of all
193,859.

Route drawing stayed the slow part even so, because every trip needed its own API call and its own
render.

### Two map libraries

The trajectory map uses Google Maps, because it needs the Directions API to draw routes on real
roads. The pickup map only has to mark the 10 busiest spots for the chosen dates, so Leaflet with
OpenStreetMap tiles was enough. The split was deliberate.

## The hardest part

This was my part of the dashboard. Drawing a trajectory needs a route, and the data has only two
points per trip. So the map sends each trip's pickup and dropoff to the Google Directions API, and
draws the driving route that comes back.

Sending every request at once would get the page rate-limited by Google. So the map sends them in
batches of 10, with a two-second pause before the next 10. It also skips trips with invalid
coordinates, and fits the map to the routes as they arrive. Simplified from `script/svgMap.js`:

```js
function plotAllRoutes(data) {
	const directionsService = new google.maps.DirectionsService();
	const batchSize = 10;
	let batchIndex = 0;

	const plotBatch = () => {
		const batchData = data.slice(batchIndex, batchIndex + batchSize);
		if (batchData.length === 0) return;

		batchData.forEach((route) => {
			const renderer = new google.maps.DirectionsRenderer({
				map,
				suppressMarkers: true,
				preserveViewport: true,
			});
			computeAndDisplayRoute(
				directionsService,
				renderer,
				origin(route),
				destination(route),
			);
		});

		batchIndex += batchSize;
		if (batchIndex < data.length) setTimeout(plotBatch, 2000);
	};
	plotBatch();
}
```

The top-roads graph uses the same API differently: it reads the road names out of each route's
turn-by-turn steps and counts them, with at most 20 requests in flight at once.

The trade-off is that routes are the likely driving route between two centroids, not the path the
cab took, and the map draws the 1,000-trip sample rather than every trip.

## Results

- 744,184 Chicago taxi-trip records prepared with Pandas, and 193,859 trips from 14 to 28 February
  in the dashboard's demand views
- Trip trajectories drawn on real roads on an interactive map
- Six linked views driven by one date and time control

## What I'd do next

- Group identical pickup and dropoff pairs, so each route is requested only once, and cache the
  results
- Draw road segments that many trips share only once, colored by traffic
