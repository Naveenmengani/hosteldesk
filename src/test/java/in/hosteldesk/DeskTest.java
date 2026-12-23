package in.hosteldesk;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={"DESK_PASSWORD=test-only","spring.datasource.url=jdbc:h2:mem:tests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@Transactional
class DeskTest {
    @Autowired DeskService service;
    @Autowired ObjectMapper mapper;

    DeskService.State send(String fields) throws Exception {
        return service.apply(mapper.readValue("{\"version\":" + service.snapshot().version() + "," + fields + "}",DeskService.Command.class));
    }
    long admit() throws Exception {
        send("\"action\":\"addRoom\",\"room\":101,\"capacity\":2");
        return send("\"action\":\"admit\",\"room\":101,\"bed\":1,\"name\":\"Test Student\",\"phone\":\"0000000001\",\"rate\":6000").residents().getFirst().id();
    }
    @Test void occupiedBedRejected() throws Exception {
        admit();
        assertThrows(IllegalArgumentException.class,()->send("\"action\":\"admit\",\"room\":101,\"bed\":1,\"name\":\"Second\",\"phone\":\"0000000002\",\"rate\":6000"));
    }
    @Test void staleUpdateRejected() throws Exception {
        admit();
        var outdated=mapper.readValue("{\"action\":\"addRoom\",\"version\":0,\"room\":201,\"capacity\":2}",DeskService.Command.class);
        assertThrows(DeskService.Conflict.class,()->service.apply(outdated));
    }
    @Test void cannotPayTooMuch() throws Exception {
        long id=admit();
        assertThrows(IllegalArgumentException.class,()->send("\"action\":\"pay\",\"id\":"+id+",\"amount\":6100,\"method\":\"Cash\""));
    }
    @Test void partialPaymentBlocksDeparture() throws Exception {
        long id=admit();
        var s=send("\"action\":\"pay\",\"id\":"+id+",\"amount\":1400,\"method\":\"UPI\"");
        assertEquals(4600, DeskService.due(s,s.residents().getFirst()));
        assertThrows(IllegalArgumentException.class,()->send("\"action\":\"checkout\",\"id\":"+id));
    }
    @Test void moveAndCheckoutKeepReceipt() throws Exception {
        long id=admit();
        send("\"action\":\"pay\",\"id\":"+id+",\"amount\":6000,\"method\":\"UPI\"");
        send("\"action\":\"addRoom\",\"room\":202,\"capacity\":1");
        send("\"action\":\"move\",\"id\":"+id+",\"room\":202,\"bed\":1");
        var s=send("\"action\":\"checkout\",\"id\":"+id);
        assertNotNull(s.residents().getFirst().departed());
        assertEquals(101,s.payments().getFirst().room());
        assertEquals(202,s.residents().getFirst().room());
        assertEquals(s.version(),s.events().size());
    }
    @Test void noOverlappingLeave() throws Exception {
        long id=admit();
        String day=service.snapshot().today().toString();
        String fields="\"action\":\"leave\",\"id\":"+id+",\"start\":\""+day+"\",\"end\":\""+day+"\",\"reason\":\"Visit\"";
        send(fields);
        assertThrows(IllegalArgumentException.class,()->send(fields));
    }
}
