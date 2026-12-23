package in.hosteldesk;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DeskService {
    record Room(int number, int capacity, boolean blocked) {}
    record Resident(long id, String name, String phone, int room, int bed, int rate,
                    LocalDate joined, LocalDate departed) {}
    record Payment(long id, long resident, int amount, String method, LocalDate paid, int room) {}
    record Ticket(long id, int room, String title, String priority, String status, LocalDate created) {}
    record Leave(long id, long resident, LocalDate start, LocalDate end, String reason, String status) {}
    record Event(long id, String note, LocalDate created) {}
    record State(long version, LocalDate today, List<Room> rooms, List<Resident> residents,
                 List<Payment> payments, List<Ticket> tickets, List<Leave> leaves, List<Event> events) {}
    record Command(String action, Long version, long id, int room, int bed, int capacity, int rate,
                   String name, String phone, int amount, String method, String title, String priority,
                   LocalDate start, LocalDate end, String reason, String status) {}

    static class Conflict extends RuntimeException {}
    private final JdbcTemplate db;
    private final Clock clock;
 
    DeskService(JdbcTemplate db, Clock clock) { this.db = db; this.clock = clock; }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public State snapshot() {
        return new State(db.queryForObject("select revision from workspace where id=1", Long.class),
            LocalDate.now(clock),
            db.query("select * from rooms order by room_no", (r,i) -> new Room(
                r.getInt("room_no"), r.getInt("capacity"), r.getBoolean("blocked"))),
            db.query("select * from residents order by id desc", (r,i) -> new Resident(
                r.getLong("id"), r.getString("full_name"), r.getString("phone"), r.getInt("room_no"),
                r.getInt("bed"), r.getInt("rate"), r.getObject("joined",LocalDate.class),
                r.getObject("departed",LocalDate.class))),
            db.query("select * from payments order by id desc", (r,i) -> new Payment(
                r.getLong("id"), r.getLong("resident"), r.getInt("amount"), r.getString("method"),
                r.getObject("paid", LocalDate.class), r.getInt("room_no"))),
            db.query("select * from tickets order by id desc", (r,i) -> new Ticket(
                r.getLong("id"), r.getInt("room_no"), r.getString("title"), r.getString("priority"),
                r.getString("status"), r.getObject("created", LocalDate.class))),
            db.query("select * from absences order by id desc", (r,i) -> new Leave(
                r.getLong("id"), r.getLong("resident"), r.getObject("starts", LocalDate.class),
                r.getObject("ends", LocalDate.class), r.getString("reason"), r.getString("status"))),
            db.query("select * from events order by id desc limit 200", (r,i) -> new Event(
                r.getLong("id"), r.getString("note"), r.getObject("created", LocalDate.class))));
    }

    private static void require(boolean ok, String message) {
        if (!ok) throw new IllegalArgumentException(message);
    }
    private static String text(String value, int max) {
        require(value != null && !value.isBlank() && value.strip().length() <= max, "Check the text fields.");
        return value.strip();
    }
    private static Room room(State s, int number) {
        return s.rooms.stream().filter(r -> r.number == number).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Room not found."));
    }
    private static Resident active(State s, long id) {
        return s.residents.stream().filter(r -> r.id == id && r.departed == null).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Select an active resident."));
    }
    private static String slot(State s, Command c) {
        Room room = room(s, c.room);
        require(!room.blocked && c.bed >= 1 && c.bed <= room.capacity &&
            s.residents.stream().noneMatch(r -> r.departed == null && r.room == c.room && r.bed == c.bed),
            "Choose a vacant bed in an open room.");
        return c.room + "-" + c.bed;
    }
    static long due(State s, Resident r) {
        long months = 1 + ChronoUnit.MONTHS.between(YearMonth.from(r.joined),
                YearMonth.from(r.departed == null ? s.today : r.departed));
        return months * r.rate - s.payments.stream().filter(p -> p.resident == r.id).mapToLong(Payment::amount).sum();
    }

    @Transactional
    public State apply(Command c) {
        require(c.action != null && c.version != null, "Action and version are required.");
        // The conditional write locks one property until both the change and its event commit.
        if (db.update("update workspace set revision=revision+1 where id=1 and revision=?",c.version) != 1)
            throw new Conflict();
        State s = snapshot();
        long next = s.version + 1000;
        String note;
        switch (c.action) {
            case "addRoom" -> {
                require(c.room >= 101 && c.room <= 999 && c.room % 100 != 0 && c.capacity >= 1 && c.capacity <= 6,
                        "Enter a three-digit room and 1–6 beds.");
                require(s.rooms.stream().noneMatch(r -> r.number == c.room), "Room already exists.");
                db.update("insert into rooms(room_no,capacity) values(?,?)", c.room,c.capacity);
                note = "Added room " + c.room;
            }
            case "block" -> {
                Room r = room(s,c.room);
                require(s.residents.stream().noneMatch(p -> p.room == c.room && p.departed == null),
                        "Move all residents before blocking the room.");
                db.update("update rooms set blocked=? where room_no=?", !r.blocked,c.room);
                note = (r.blocked ? "Reopened" : "Blocked") + " room " + c.room;
            }
            case "admit" -> {
                String name = text(c.name,80), phone = text(c.phone,10), target = slot(s,c);
                require(phone.matches("[0-9]{10}") && c.rate >= 1 && c.rate <= 100000,
                        "Check the phone and monthly rent.");
                require(s.residents.stream().noneMatch(r -> r.departed == null && phone.equals(r.phone)),
                        "Phone already belongs to a current resident.");
                db.update("insert into residents(id,full_name,phone,room_no,bed,rate,joined,active_slot,active_phone) values(?,?,?,?,?,?,?,?,?)",
                        next,name,phone,c.room,c.bed,c.rate,s.today,target,phone);
                note = "Checked in " + name + " to " + target;
            }
            case "move" -> {
                Resident r = active(s,c.id);
                String target = slot(s,c);
                db.update("update residents set room_no=?,bed=?,active_slot=? where id=?", c.room,c.bed,target,c.id);
                note = "Moved " + r.name + " from " + r.room + "-" + r.bed + " to " + target;
            }
            case "pay" -> {
                Resident r = active(s,c.id);
                require(c.amount > 0 && c.amount <= due(s,r), "Payment must be positive and within the balance.");
                require(List.of("UPI","Cash","Bank transfer").contains(text(c.method,16)), "Invalid method.");
                db.update("insert into payments values(?,?,?,?,?,?)",next,c.id,c.amount,c.method.strip(),s.today,r.room);
                note = "Recorded ₹" + c.amount + " for " + r.name + " · receipt " + next;
            }
            case "checkout" -> {
                Resident r = active(s,c.id);
                require(due(s,r) == 0, "Clear outstanding rent before checkout.");
                db.update("update residents set departed=?,active_slot=null,active_phone=null where id=?",s.today,c.id);
                db.update("update absences set status='Cancelled' where resident=? and status in ('Pending','Approved') and ends>=?",c.id,s.today);
                note = "Checked out " + r.name + " from " + r.room + "-" + r.bed;
            }
            case "ticket" -> {
                room(s,c.room);
                require(List.of("High","Normal","Low").contains(text(c.priority,10)), "Invalid priority.");
                db.update("insert into tickets values(?,?,?,?,?,?)",next,c.room,text(c.title,140),c.priority.strip(),"Open",s.today);
                note = "Opened repair #" + next + " for room " + c.room;
            }
            case "advance" -> {
                Ticket t = s.tickets.stream().filter(v -> v.id == c.id && !v.status.equals("Resolved")).findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("Select an unresolved request."));
                String status = t.status.equals("Open") ? "In progress" : "Resolved";
                db.update("update tickets set status=? where id=?",status,c.id);
                note = "Repair #" + c.id + " · " + status;
            }
            case "leave" -> {
                Resident r = active(s,c.id);
                require(c.start != null && c.end != null && !c.start.isBefore(s.today) && !c.end.isBefore(c.start),
                        "Choose a valid date range starting today or later.");
                require(s.leaves.stream().noneMatch(l -> l.resident == c.id &&
                        List.of("Approved","Pending").contains(l.status) && !c.start.isAfter(l.end) && !c.end.isBefore(l.start)),
                        "Existing leave overlaps these dates.");
                db.update("insert into absences values(?,?,?,?,?,?)",next,c.id,c.start,c.end,text(c.reason,120),"Pending");
                note = "Leave requested for " + r.name;
            }
            case "decide" -> {
                require(List.of("Approved","Declined").contains(text(c.status,16)), "Invalid decision.");
                require(db.update("update absences set status=? where id=? and status='Pending'",c.status.strip(),c.id)==1,
                        "Select a pending request.");
                note = c.status.strip() + " leave #" + c.id;
            }
            default -> throw new IllegalArgumentException("Unknown action.");
        }
        db.update("insert into events values(?,?,?)",next,note,s.today);
        return snapshot();
    }
}
