# Smartphone Garage and valet

Open **Phone → Garage**. **My garages** shows the four pickup sites and filters the collection by its saved storage location. Use **Pickup locations** to pin a site in the local map, or to start its existing regional itinerary when across town. The final leg pins the actual bay once you arrive in the district.

- **Chester Driveway:** the gold bay on the paved family driveway, in the same physical location whether the session uses the house or street coordinate frame. The starter-car tutorial must be finished before using valet.
- **Apartment 2B Garage:** the gold bay in the existing 721 East resident lot; requires the 2B lease and keys. No new underground interior.
- **Uptown Penthouse Valet:** the gold bay on the Studio Row/Uptown apron beside Violet Switch; requires the existing Uptown Penthouse purchase. Pick up outside, not in the penthouse interior.
- **TGG Motors Yard:** the gold bay on the authored Chester Motors Yard parcel adjoining Columbia Street / US 321 Business. The Meridian repair shop remains in place and is not a valet location.

Park the car inside a marked bay and step out. The card's **Store at…** action moves the car into storage, not out of ownership. One vehicle may be deployed at a time. If none is out, **Call to…** brings an owned stored or otherwise inactive vehicle to your present pickup bay, including from other unlocked neighborhoods. Calling and storing are free. Stored cars do not create simultaneous outdoor copies, and they cannot be retrieved to arbitrary streets.

A blocked bay, unstable stance, active story/ride, occupied or borrowed vehicle, or refused save will not move a car. A successful action writes the storage ledger and exact stable location checkpoint together before changing the vehicle in the scene. Receipts are kept in the save and the garage shows both the storage location and checked-out status after **Reload → Continue**.

Local QA uses a disposable slot. For visual proof, build or serve with `VITE_TGG_FAMILY_HOUSE_QA=1`, bind to `127.0.0.1`, then run `node scripts/check-garage-valet.mjs http://127.0.0.1:<port>/world.html <report-folder> desktop` (also `mobile` for 390 × 844 portrait touch). The browser starts from seeded career progress and checkpoints near the long-distance destinations, then uses the live phone for all valet interactions.
