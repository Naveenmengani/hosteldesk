# Follow a check-in through HostelDesk

Start in [the dashboard](../web/app.js) and search for the action named `admit`. Then open [the browser logic](../web/desk.js), [the controller](../src/main/java/in/hosteldesk/DeskController.java), [the service](../src/main/java/in/hosteldesk/DeskService.java) and [the SQL schema](../src/main/resources/schema.sql).

## 1. From a room to a request

1. The map draws one tile per room. Each segment stands for one bed. Selecting the tile calls `roomDetail`.
2. `vacancies` skips blocked rooms and removes beds assigned to active residents. Bed numbers start at 1. The interface prints 1 as A, 2 as B and 3 as C.
3. The check-in form gathers the resident's name, fictional phone, bed and monthly rate. Its submit handler converts the numeric fields and splits a choice like 103-3 into room 103 and bed 3.
4. `commit` chooses the storage path. On GitHub Pages, `demoChange` modifies a copy of the browser state. Spring serves a different runtime flag and the browser sends an authenticated JSON request to the server.
5. After a successful change, `render` reconstructs the screen from the updated data. An unsuccessful request keeps the form open with an error.

## 2. Inspect the HTTP exchange

Spring Security requires sign-in. Open the browser developer tools, select Network, and load the overview. GET /api/desk returns a CSRF token and the current state. POST /api/desk sends the token in the X-CSRF-TOKEN header. Each command uses the latest state version.

For an empty workspace, the first request may look like this.

```json
{"action":"addRoom","version":0,"room":103,"capacity":3}
```

After that succeeds, the next version is 1.

```json
{"action":"admit","version":1,"name":"Sample Resident","phone":"0000088888","room":103,"bed":3,"rate":6500}
```

The server returns the new snapshot. In this example, the resident ID is 1002. A payment refers to that ID even if the resident moves.

```json
{"action":"pay","version":2,"id":1002,"amount":1500,"method":"UPI"}
```

| Response | Meaning |
| --- | --- |
| 200 | Saved and returned the updated workspace |
| 400 | Malformed JSON, wrong type or unexpected field |
| 403 | Missing or invalid CSRF token |
| 409 | Stale workspace version. Reload the record before trying again |
| 422 | A hostel rule rejected the change |

## 3. Why two managers cannot take the same bed

`DeskService.apply` starts a transaction. A conditional SQL update increments the revision only if the version matches. This serializes writes for the property. If another tab has already committed a change, the update affects zero rows and returns a conflict.

The service checks the room, bed range, occupancy, resident phone and rent. The database also has unique columns for active slots and phone numbers. Checkout clears those two columns while keeping the original resident record. A failed rule rolls back both the revision and the attempted change. Successful commands append an event before the transaction commits.

The single revision keeps the example understandable. At higher traffic, independent properties could use separate revision rows and paginated reads. Browser-only storage is intended for a single demo session and offers no transactional multi-user guarantee.

## 4. Follow the money

A resident admitted in December at ₹6,500 owes ₹6,500 immediately. A ₹1,500 payment leaves ₹5,000. If January starts with no other payment, the balance becomes ₹11,500. A ₹6,000 payment then clears December and pays ₹1,000 toward January. The January collection chart shows ₹1,000 for this resident.

The service calculates total rent from calendar months and subtracts all recorded payments. It refuses overpayment. The payment table stores the room at payment time so later bed moves preserve the receipt history.

## 5. Read a test and make a change

Open [DeskTest.java](../src/test/java/in/hosteldesk/DeskTest.java). Find `partialPaymentBlocksDeparture` and trace how the calculation reaches ₹4,600. Then run the [browser tests](../tests/browser.py) to see the corresponding user actions. For practice, add a second test for an invalid bed number and run `mvn test`.

The [delivery workflow](../.github/workflows/check.yml) runs the demo and server tests before publishing the static folder. No database credentials or resident records are built into the demo.
