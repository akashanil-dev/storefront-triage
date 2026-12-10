package ai.naamaa.triage;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:triage;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "triage.worker.enabled=false"
})
@AutoConfigureMockMvc
class ReportApiTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;
    static final String REPORTS = "/api/reports";
    static final String HEADER = "X-Tenant-Id";

    String submit(String tenant) throws Exception {
        var body = api.perform(post(REPORTS).header(HEADER, tenant).contentType("application/json")
                .content("""
                    {"title":" Booking stalls ","description":"Spinner stays after tapping Book."}
                    """)).andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.title").value("Booking stalls"))
                .andExpect(jsonPath("$.triageState").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asText();
    }

    @Test void tenantScopedReadsAndWrites() throws Exception {
        var id = submit("shop-one");
        api.perform(get(REPORTS).header(HEADER, "shop-one")).andExpect(jsonPath("$[0].id").value(id));
        api.perform(get(REPORTS).header(HEADER, "shop-two")).andExpect(jsonPath("$", hasSize(0)));
        api.perform(patch(REPORTS + "/" + id + "/status").header(HEADER, "shop-two")
                .contentType("application/json").content("{\"status\":\"IN_PROGRESS\"}"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").exists());
        api.perform(get(REPORTS).header(HEADER, "shop-one")).andExpect(jsonPath("$[0].status").value("OPEN"));
    }

    @Test void requiresTenantAndValidPayloadAndFilters() throws Exception {
        api.perform(get(REPORTS)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").exists());
        api.perform(get(REPORTS).header(HEADER,"  ")).andExpect(status().isBadRequest());
        api.perform(post(REPORTS).header(HEADER,"shop-three").contentType("application/json")
                .content("{\"title\":\"   \",\"description\":\"test\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").exists());
        api.perform(get(REPORTS).header(HEADER, "shop-three").param("priority","URGENT"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").exists());
    }

    @Test void requiresNamedStatusAndJsonMediaType() throws Exception {
        var id = submit("shop-five");
        var path = REPORTS + "/" + id + "/status";
        api.perform(patch(path).header(HEADER, "shop-five").contentType("application/json")
                .content("{\"status\":1}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("IN_PROGRESS")));
        api.perform(post(REPORTS).header(HEADER, "shop-five").contentType("text/plain")
                .content("text")).andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test void lifecycleAndFilters() throws Exception {
        var id = submit("shop-four");
        var path = REPORTS + "/" + id + "/status";
        api.perform(patch(path).header(HEADER,"shop-four").contentType("application/json")
                .content("{\"status\":\"RESOLVED\"}")).andExpect(status().isConflict());
        for (var state : new String[]{"IN_PROGRESS","IN_PROGRESS","RESOLVED"}) {
            api.perform(patch(path).header(HEADER,"shop-four").contentType("application/json")
                    .content(json.writeValueAsString(java.util.Map.of("status",state))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value(state));
        }
        api.perform(get(REPORTS).header(HEADER,"shop-four").param("status","OPEN"))
                .andExpect(jsonPath("$", hasSize(0)));
        api.perform(get(REPORTS).header(HEADER,"shop-four").param("status","RESOLVED"))
                .andExpect(jsonPath("$[0].id").value(id));
    }
}
