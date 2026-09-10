# 04: Add a rental and see it listed

**What to build:** A landlord adds a rental through a single form — address, rent, tenant name and phone, advance, start date — and it appears in a list. Behind that one form, a Property, a Unit, a Tenant and a Lease are created. Ten real units can be entered in one sitting, offline, and survive a force-quit.

**Blocked by:** 02, 03

**Status:** ready-for-agent

Establishes the portfolio store: one subscription to the whole portfolio, exposed to every screen as a single interface (ADR-0003). Screens read from it; they do not query Firestore.

- [ ] One scrolling form creates Property, Unit, Tenant and Lease together
- [ ] A property with no subdivisions gets exactly one unit, created silently and not shown in the interface
- [ ] Adding further units to an existing property is possible but does not clutter the single-unit case
- [ ] A lease may cover more than one unit, with a single combined rent
- [ ] Tenant fields: name, phone, CNIC number, one alternate contact, free-text notes
- [ ] Creating a second active lease on a unit is refused, with a clear message
- [ ] Everything works with no network; entries survive force-quitting the app while still offline
- [ ] Entries sync to the other device once connectivity returns
- [ ] A list screen shows every lease with its tenant, units and rent
