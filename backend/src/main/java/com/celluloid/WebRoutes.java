package com.celluloid;

import org.springframework.boot.autoconfigure.condition.ConditionalOnResource;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@ConditionalOnResource(resources = "classpath:static/index.html")
@Controller
class WebRoutes {
    @GetMapping({"/", "/films", "/films/{id:[0-9]+}", "/diary", "/my-films", "/watchlist", "/analytics", "/credits", "/profile", "/edit-profile", "/members", "/profile/{handle}", "/people/{id}"})
    String entry() {
        return "forward:/index.html";
    }
}
