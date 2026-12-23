package in.hosteldesk;

import java.util.Map;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;

@RestController
public class DeskController {
    private final DeskService desk;
    DeskController(DeskService desk) { this.desk = desk; }

    @GetMapping(value = "/runtime.js", produces = "application/javascript")
    public String runtime() { return "window.HOSTEL_SERVER=true;"; }

    @GetMapping("/api/desk")
    public Map<String,Object> state(CsrfToken token) {
        return Map.of("csrf", token.getToken(), "data", desk.snapshot());
    }

    @PostMapping("/api/desk")
    public DeskService.State apply(@RequestBody DeskService.Command command) {
        return desk.apply(command);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<?> invalid(IllegalArgumentException e) {
        return ResponseEntity.unprocessableEntity().body(Map.of("message", e.getMessage()));
    }

    @ExceptionHandler(DeskService.Conflict.class)
    ResponseEntity<?> conflict() {
        return ResponseEntity.status(409).body(Map.of("message", "Another action changed the desk. Please try again."));
    }
}
