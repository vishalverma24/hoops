package com.hoops.match;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Server-Sent Events for live scores. Viewers subscribe per match; every saved or
 * undone event pushes "score". Kept in memory: fine for one instance (Render free tier).
 */
@Slf4j
@Service
public class LiveService {
    private final Map<UUID, Set<SseEmitter>> subscribers = new ConcurrentHashMap<>();

    public SseEmitter subscribe(UUID matchId) {
        SseEmitter emitter = new SseEmitter(0L); // no server-side timeout; client reconnects if dropped
        Set<SseEmitter> set = subscribers.computeIfAbsent(matchId, k -> new CopyOnWriteArraySet<>());
        set.add(emitter);
        Runnable remove = () -> set.remove(emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(e -> remove.run());
        try {
            emitter.send(SseEmitter.event().name("hello").data(matchId.toString()));
        } catch (IOException e) {
            remove.run();
        }
        return emitter;
    }

    public void publish(UUID matchId, String eventName) {
        Set<SseEmitter> set = subscribers.get(matchId);
        if (set == null) return;
        for (SseEmitter e : set) {
            try {
                e.send(SseEmitter.event().name(eventName).data(matchId.toString()));
            } catch (IOException | IllegalStateException ex) {
                set.remove(e);
            }
        }
    }

    /** Proxies close idle connections; a comment every 25 s keeps them open. */
    @Scheduled(fixedRate = 25_000)
    void heartbeat() {
        subscribers.forEach((id, set) -> {
            for (SseEmitter e : set) {
                try {
                    e.send(SseEmitter.event().comment("ping"));
                } catch (IOException | IllegalStateException ex) {
                    set.remove(e);
                }
            }
        });
    }
}
