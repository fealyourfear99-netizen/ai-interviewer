# FlexHire Question Studio · Two real outputs

Both jobs are fictional. These are the drafts from the protected n8n workflow. The extra review notes below are separate from the generated text. The scores estimate the question sets, not applicant performance. Neither example counts toward the held-out benchmark.

## Backend engineer

AI review 97/100 · 1 writing pass(es)

### What to double-check before using these questions

- Q1 should distinguish network I/O handled through the OS from work explicitly assigned to the libuv worker pool.
- Q2 should specify whether tracking numbers may be missing. If every shipment must have a number, require a non-null value as well as uniqueness.
- Q4 needs a rule for tied timestamps. For example, if a higher event ID wins a tie and timestamps are required, order by created_at DESC, id DESC and index parcel_id, created_at DESC, id DESC.
- Q6 should distinguish concurrency from a requests-per-second quota. A circuit breaker alone does not enforce that quota.

### 1 · Node.js

**When building a tracking API in Node.js, you have several asynchronous tasks to perform for a single request. How does the runtime handle these without using multiple threads for the code?**

**Example answer** — Node.js uses an event loop to manage asynchronous operations. When an I/O task like a database query or network request is initiated, it is delegated to the operating system or a pool, and the main thread continues executing other code. Once the task completes, a callback or promise resolution is placed in a queue, and the event loop executes it when the call stack is empty. This allows a single thread to handle thousands of concurrent connections efficiently.

**Alternative** — One could mention that for specific tasks like file system access or crypto, Node.js uses the libuv thread pool, though the JavaScript execution remains single-threaded.

**Common mistake** — Assuming that every asynchronous function runs on a separate background thread, which would lead to high memory overhead.

- **0/4** — The response incorrectly states that Node.js creates a new thread for every incoming API request.
- **2/4** — The response mentions the event loop but fails to explain how it avoids blocking the main thread during I/O.
- **4/4** — The response accurately describes the event loop, the non-blocking nature of I/O, and the delegation of tasks to handle concurrency on a single thread.

### 2 · SQL

**Table shipments has columns id, tracking_number, and status. How would you ensure that every tracking_number is unique while also speeding up lookups by that specific column?**

**Example answer** — You should create a unique index on the tracking_number column. This serves two purposes: the database engine enforces a constraint that prevents duplicate values from being inserted, and it creates a B-tree structure that allows the engine to find specific rows in logarithmic time rather than performing a full table scan. This is standard practice for primary or secondary keys used frequently in filter clauses.

**Alternative** — One could define the column as a Primary Key if it is the main identifier, which automatically creates a unique index.

**Common mistake** — Creating a regular index and then attempting to check for existence via a separate Select query in application code, which is prone to race conditions.

- **0/4** — The response does not mention indexes or constraints as a solution for uniqueness or performance.
- **2/4** — The response suggests using an index for speed but forgets to mention the unique constraint requirement.
- **4/4** — The response correctly identifies that a unique index satisfies both the data integrity requirement and the performance goal.

### 3 · Node.js

**A parcel tracking endpoint performs heavy JSON parsing and complex data transformation on every request. Why might this cause the entire API to stop responding to other users?**

**Example answer** — JSON parsing and data transformation are CPU-bound tasks that run on the main JavaScript thread. Because the Node.js event loop is single-threaded for executing JavaScript, a long-running synchronous computation blocks the loop, preventing it from processing other incoming requests or I/O callbacks. This results in increased latency or a total hang for all users until the heavy computation finishes.

**Alternative** — One could suggest offloading these tasks to worker threads or a separate microservice to keep the main event loop free.

**Common mistake** — Attributing the delay to network I/O or database waiting times when the bottleneck is actually local CPU execution.

- **0/4** — The response suggests the issue is caused by too many database connections rather than CPU blocking.
- **2/4** — The response identifies that the code is slow but does not explain that it blocks the event loop for other users.
- **4/4** — The response clearly explains that CPU-bound tasks block the single-threaded event loop, stopping all other concurrent processing.

### 4 · SQL

**Table parcel_events has id, parcel_id, event_type, and created_at. You need the latest event for a specific parcel_id. How do you write this efficiently for a large table?**

**Example answer** — You should use a query that filters by parcel_id and orders the results by created_at in descending order, then limits the result to one row. To make this efficient, a composite index should be created on the parcel_id and created_at columns. This allows the database to jump directly to the relevant parcel's records and read the most recent one from the index in a single pass without sorting the entire table.

**Alternative** — Using a correlated subquery or a window function like Rank, though these are often less performant than a simple Limit for a single record.

**Common mistake** — Fetching all events for a parcel into application memory and sorting them there, which wastes network bandwidth and memory.

- **0/4** — The response suggests selecting all rows and manually finding the last one without mentioning ordering or indexes.
- **2/4** — The response mentions ordering by date and limiting to one but omits the need for a composite index to ensure efficiency.
- **4/4** — The response describes using an order by clause with a limit and emphasizes the importance of a composite index on both columns.

### 5 · SQL

**A shipment update involves writing to tables shipments and audit_logs. How do you ensure that either both writes succeed or both fail if the system crashes mid-way?**

**Example answer** — You must wrap both insert or update operations within a single database transaction. By starting a transaction, performing the writes, and then committing, you utilize the Atomicity property of ACID. If any error occurs or the connection is lost before the commit, the database performs a rollback, ensuring that no partial data is left in the system. This maintains data integrity between the shipment status and its corresponding log entry.

**Alternative** — Using a stored procedure that handles the transaction logic internally on the database server.

**Common mistake** — Relying on application-level logic to 'undo' the first write if the second fails, which fails if the application itself crashes.

- **0/4** — The response does not mention transactions or any mechanism for atomicity.
- **2/4** — The response mentions using a try-catch block in code but does not explain how the database transaction ensures atomicity.
- **4/4** — The response correctly identifies database transactions and the concept of atomicity to ensure both writes are treated as a single unit.

### 6 · Node.js

**The tracking API must call an external customs service for every parcel. How would you prevent a sudden spike in tracking requests from overwhelming that external service?**

**Example answer** — You should implement a concurrency control mechanism or a rate limiter. In Node.js, this can be done using a queue with a fixed number of workers or a library that limits the number of active promises. By decoupling the incoming API requests from the outgoing service calls, you can buffer the load and process requests at a steady rate that the external service can handle, returning a pending status or using a back-pressure strategy if the queue grows too large.

**Alternative** — Implementing a circuit breaker pattern to stop making requests entirely if the external service starts failing or timing out.

**Common mistake** — Using a simple loop or Promise.all on the entire batch of requests, which triggers all network calls simultaneously.

- **0/4** — The response suggests just letting the requests fail or asking the external service to upgrade their servers.
- **2/4** — The response suggests adding a delay or timeout but doesn't explain how to manage the concurrent execution count.
- **4/4** — The response proposes a queue or concurrency-limited pool to control the flow of outgoing requests and protect the external dependency.

## Customer support specialist

AI review 96.5/100 · 1 writing pass(es)

### What to double-check before using these questions

- Q1 should ask for a sample message. Only quote a delivery status that has been verified.
- Q4 should reward escalating every refund request to a manager as required by the brief. Investigation can happen alongside escalation. Do not require the customer to prove a delay.
- Q6 should avoid assuming the employer offers multiple service tiers. Accept reasoning based on the supplied deadlines and impact.

### 1 · Communication

**A customer asks for an update on their same-day delivery which is still two hours away from its deadline; how do you structure a short response that manages their expectations?**

**Example answer** — The response should acknowledge the request, confirm the current status (such as 'out for delivery'), reiterate the expected delivery window, and provide a tracking link. This approach builds trust by showing the request is heard while maintaining the original service agreement.

**Alternative** — Provide the specific courier's progress if the internal system shows they are currently on the correct route to that neighborhood.

**Common mistake** — Giving a specific, unconfirmed arrival time like '10 minutes away' which could lead to frustration if there is a minor delay.

- **0/4** — The response is rude, dismissive, or ignores the customer's request entirely.
- **2/4** — The response confirms the status but fails to reiterate the deadline or provide tracking information.
- **4/4** — The response acknowledges the customer, confirms the current status, restates the deadline, and provides tracking.

### 2 · Triage

**You receive five support tickets at once: three are general status checks, one reports a lost medical supply parcel, and one is a refund request; which do you handle first and why?**

**Example answer** — The lost medical supply parcel must be handled first because it is time-sensitive and carries a high impact for the customer's well-being. Triage is based on the severity of the consequences and the nature of the parcel contents rather than arrival time.

**Alternative** — Quickly provide the status checks if they take seconds to resolve, then immediately pivot to the medical parcel.

**Common mistake** — Handling tickets strictly in the order they arrived (First-In, First-Out) without assessing the urgency of the contents.

- **0/4** — Picks a random ticket or the easiest one without considering urgency.
- **2/4** — Identifies the medical parcel as the priority but cannot explain the reasoning behind the choice.
- **4/4** — Prioritizes the medical parcel due to high impact/urgency and explains the logic of risk-based triage.

### 3 · Communication

**A courier reports a vehicle breakdown that will delay ten same-day deliveries by three hours; what key information must you include in your proactive message to these customers?**

**Example answer** — The message must include a transparent reason for the delay (vehicle issue), the new estimated delivery window, an apology for the inconvenience, and a contact method for urgent questions. Proactive updates prevent a surge of frustrated incoming calls.

**Alternative** — Offer an immediate small discount or credit toward a future delivery as a gesture of goodwill for the delay.

**Common mistake** — Being vague about the delay reason or failing to provide a new estimated time, which leaves the customer in limbo.

- **0/4** — Sends a generic message that does not mention the delay or the new time.
- **2/4** — Mentions the delay and the reason but forgets to provide a new estimated time or an apology.
- **4/4** — Includes the reason for the delay, the new estimated delivery time, a sincere apology, and contact details.

### 4 · Triage

**A customer demands an immediate refund because their food delivery arrived cold, but company policy requires a manager's approval; how do you decide whether to escalate this immediately or investigate further?**

**Example answer** — Check the delivery timestamps and the courier's route history to see if the delivery was delayed by the company. If the data shows a significant delay on the courier's end, escalate the request to a manager with the evidence to support a fast approval.

**Alternative** — Offer a redelivery of the items first if the customer is willing, as this might resolve the issue without needing a refund escalation.

**Common mistake** — Escalating the refund request to a manager without checking if the delivery was actually late according to the system logs.

- **0/4** — Escalates the request immediately without any investigation or data check.
- **2/4** — Checks the delivery time but does not gather the necessary evidence (like route history) before escalating.
- **4/4** — Reviews delivery timestamps and route data, confirms the delay, and prepares a summary for the manager's approval.

### 5 · Communication

**A customer is shouting because a high-value parcel is marked as delivered but they cannot find it; how do you de-escalate the call while starting the search process?**

**Example answer** — Use a calm, professional tone to acknowledge their frustration without admitting fault, then pivot to investigative questions like 'Was there a specific safe place requested?'. This shifts the conversation from an emotional conflict to a collaborative problem-solving task.

**Alternative** — Offer to call the driver immediately to get a physical description of where the parcel was placed while keeping the customer on the line.

**Common mistake** — Becoming defensive or arguing with the customer about the 'delivered' status in the system.

- **0/4** — Responds with aggression or hangs up on the customer.
- **2/4** — Stays calm but fails to ask helpful investigative questions to locate the parcel.
- **4/4** — Maintains a calm tone, validates the customer's frustration, and asks specific questions to help locate the item.

### 6 · Triage

**During a peak hour, you have a queue of twenty delayed parcels; how do you categorize these to ensure the most critical issues are resolved before the end of the business day?**

**Example answer** — Categorize the queue by service level (Express vs. Standard), item sensitivity (perishables or medications vs. dry goods), and the time remaining until the final daily delivery window closes. This ensures that items with the highest risk of total loss are addressed first.

**Alternative** — Group the delays by geographic zone to see if a single backup driver can resolve multiple high-priority issues in one trip.

**Common mistake** — Focusing only on the customers who are calling the most frequently, rather than the objective priority of the parcels.

- **0/4** — Attempts to work through the list in random order with no categorization.
- **2/4** — Categorizes by one factor, such as time, but ignores the sensitivity of the items or service levels.
- **4/4** — Categorizes by service level, item sensitivity, and time remaining to maximize the number of successful high-priority deliveries.
