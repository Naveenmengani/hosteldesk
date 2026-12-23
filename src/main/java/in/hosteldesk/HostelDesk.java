package in.hosteldesk;

import java.time.*;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.config.Customizer;

@SpringBootApplication
public class HostelDesk {
    public static void main(String[] args) {
        SpringApplication.run(HostelDesk.class, args);
    }

    @Bean Clock clock() { return Clock.system(ZoneId.of("Asia/Kolkata")); }

    @Bean SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(a -> a.anyRequest().authenticated())
                .formLogin(Customizer.withDefaults())
                .logout(l -> l.invalidateHttpSession(true).deleteCookies("JSESSIONID"))
                .build();
    }
}
