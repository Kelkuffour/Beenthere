# Development sample photographs

`scripts/seed-dev.mjs` uses stock photographs from [Unsplash](https://unsplash.com) so the
interface can be reviewed with real photography instead of flat placeholders.

- **Licence:** the [Unsplash License](https://unsplash.com/license) allows free use, including
  commercial use, without asking permission. Attribution is appreciated but not required.
- **What they are not:** they are generic stock images, mostly taken outside Ghana. They are
  *not* photos of the fictional "(dev seed)" places, and must never be presented as real visits.
  Every seeded image is stamped **DEV SAMPLE**, every seeded place name ends in "(dev seed)",
  and seeded text starts with `[DEV SEED]`.
- **Where they live:** downloaded at seed time from `images.unsplash.com` into `.data/dev-photos/`
  (git-ignored). Nothing is committed. Offline, the seed falls back to generated placeholders
  stamped "DEV SEED · PLACEHOLDER".
- **Never in production:** the seed refuses to run against a non-local database unless
  `ALLOW_DEV_SEED=1` is set for a throwaway environment.

Photo ids (append to `https://unsplash.com/photos/` or `https://images.unsplash.com/photo-`):

| Category | Ids |
| --- | --- |
| Restaurants | 1414235077428-338989a2e8c0, 1504674900247-0877df9cc836, 1517248135467-4c7edcad34c4, 1528605248644-14dd04022da1, 1540189549336-e6e99c3679fe, 1546069901-ba9599a7e63c, 1600891964599-f61ba0e24092, 1525610553991-2bede1a236e2, 1555396273-367ea4eb4db5 |
| Cafés | 1493857671505-72967e2e2760, 1495474472287-4d71bcdd2085, 1501339847302-ac426a4a7cbb, 1509042239860-f550ce710b93, 1521017432531-fbd92d768814, 1554118811-1e0d58224f24 |
| Bars and lounges | 1470337458703-46ad1756a187, 1514933651103-005eec06c04b, 1572116469696-31de0f17cc34, 1542314831-068cd1dbfeeb |
| Beaches | 1507525428034-b723cf961d3e, 1519046904884-53103b34b206, 1559339352-11d035aa65de, 1566073771259-6a8506099945 |
| Recreation, parks, attractions | 1534438327276-14e5300c3a48, 1441974231531-c6227db76b6e (and reused ids above) |
