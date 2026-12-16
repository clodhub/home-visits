# Visit location instructions

- Choose the search service explicitly; the component has no default service.
- For public Nominatim, follow https://operations.osmfoundation.org/policies/nominatim/, centralise requests, identify the application and display the required attribution.
- Tell customers which service receives their address. Request a search after address entry, not on every keystroke.
- Configure eligibility, radius, fees and travel allowances in the recipe.
- Check locally with `node --test tests/web.test.ts`.
