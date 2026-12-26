package com.firstgear.shared;

import com.firstgear.shared.entity.Notification;
import com.firstgear.shared.entity.NotificationChannel;
import com.firstgear.shared.entity.NotificationPriority;
import com.firstgear.shared.entity.NotificationStatus;
import com.firstgear.shared.repository.NotificationRepository;
import com.firstgear.shared.service.EmailSender;
import com.firstgear.shared.service.LogOnlySmsSender;
import com.firstgear.shared.service.LogOnlyWhatsAppSender;
import com.firstgear.shared.service.MessageSender;
import com.firstgear.shared.service.NotificationSenderJob;
import com.firstgear.shared.service.NotificationService;
import com.firstgear.shared.service.NotificationSseService;
import com.firstgear.shared.service.RoutingMessageSender;
import com.firstgear.shared.service.SmtpEmailSender;
import com.firstgear.support.IntegrationTestBase;
import com.firstgear.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Wp1NotificationsAndMailTest extends IntegrationTestBase {

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private NotificationSenderJob notificationSenderJob;

    @Autowired
    private NotificationSseService notificationSseService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private com.firstgear.shared.mapper.NotificationMapper notificationMapper;

    @Test
    void s2_phoneChannelsFallbackToEmailWhenProviderMissing() {
        AtomicInteger emailCalls = new AtomicInteger(0);
        EmailSender fakeEmail = n -> emailCalls.incrementAndGet();
        RoutingMessageSender router = new RoutingMessageSender(
                fakeEmail, new LogOnlySmsSender(), new LogOnlyWhatsAppSender());

        Notification smsWithEmail = Notification.builder()
                .channel(NotificationChannel.SMS)
                .recipientEmail("learner@example.test")
                .recipientPhone("9999900001")
                .templateCode("T1").body("Hello")
                .build();
        Notification waWithEmail = Notification.builder()
                .channel(NotificationChannel.WHATSAPP)
                .recipientEmail("learner@example.test")
                .recipientPhone("9999900001")
                .templateCode("T2").body("Hello")
                .build();
        Notification smsPhoneOnly = Notification.builder()
                .channel(NotificationChannel.SMS)
                .recipientPhone("9999900001")
                .templateCode("T3").body("Hello")
                .build();

        router.send(smsWithEmail);
        router.send(waWithEmail);
        router.send(smsPhoneOnly);

        assertThat(emailCalls.get()).isEqualTo(2);
    }

    @Test
    void s2_smtpEmailSenderDeliversRealEmailToMailpit() throws Exception {
        assumeTrue(isMailpitReachable(), "Mailpit not reachable on 127.0.0.1:8025");

        JavaMailSenderImpl mailSender = new JavaMailSenderImpl();
        mailSender.setHost("127.0.0.1");
        mailSender.setPort(1025);

        DefaultListableBeanFactory bf = new DefaultListableBeanFactory();
        bf.registerSingleton("javaMailSender", mailSender);
        SmtpEmailSender smtpSender = new SmtpEmailSender(
                bf.getBeanProvider(org.springframework.mail.javamail.JavaMailSender.class),
                "no-reply@firstgear.local",
                "127.0.0.1");

        String uniqueSubject = "WP1 Mailpit Verification " + UUID.randomUUID();
        Notification email = Notification.builder()
                .channel(NotificationChannel.EMAIL)
                .recipientEmail("wp1-test@example.test")
                .templateCode("WP1_EMAIL_TEST")
                .title(uniqueSubject)
                .body("Real SMTP delivery confirmed.")
                .build();
        email.setId(UUID.randomUUID());

        smtpSender.send(email);

        HttpClient client = HttpClient.newHttpClient();
        HttpRequest req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:8025/api/v1/messages"))
                .GET().build();
        HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
        assertThat(resp.body()).contains(uniqueSubject);
    }

    @Test
    void s3_urgentNotificationIsDispatchedImmediatelyAfterCommit() {
        String key = "S3_URGENT:" + UUID.randomUUID();
        Optional<Notification> enqueued = notificationService.enqueue(new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "STAFF",
                "Staff",
                null,
                null,
                "BREAKDOWN_ALERT",
                "Car broke down",
                "Urgent breakdown test",
                NotificationPriority.URGENT,
                "BREAKDOWN",
                UUID.randomUUID(),
                key,
                Instant.now()
        ));

        assertThat(enqueued).isPresent();
        Notification after = notificationRepository.findById(enqueued.get().getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(NotificationStatus.SENT);
        assertThat(after.getSentAt()).isNotNull();
    }

    @Test
    void s16_concurrentEnqueueWithSameDedupeKeyDoesNotFailOrAbortTransaction() throws Exception {
        String key = "S16_RACE:" + UUID.randomUUID();
        TransactionTemplate tx = new TransactionTemplate(transactionManager);

        // First: inside a single transaction, second duplicate enqueue does not abort the TX
        tx.executeWithoutResult(status -> {
            Optional<Notification> first = notificationService.enqueue(cmd(key, NotificationPriority.NORMAL));
            Optional<Notification> second = notificationService.enqueue(cmd(key, NotificationPriority.NORMAL));
            assertThat(first).isPresent();
            assertThat(second).isEmpty();
            // Subsequent query in the same transaction still succeeds
            assertThat(notificationRepository.findByDedupeKey(key)).isPresent();
        });

        // Second: concurrent race with fresh key
        String raceKey = "S16_CONCURRENT:" + UUID.randomUUID();
        int threads = 8;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        try {
            List<Future<Optional<Notification>>> futures = new java.util.ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await(5, TimeUnit.SECONDS);
                    return notificationService.enqueue(cmd(raceKey, NotificationPriority.NORMAL));
                }));
            }
            ready.await(5, TimeUnit.SECONDS);
            go.countDown();

            long insertedCount = 0;
            for (Future<Optional<Notification>> f : futures) {
                if (f.get(10, TimeUnit.SECONDS).isPresent()) {
                    insertedCount++;
                }
            }
            assertThat(insertedCount).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void s15_twoWorkersSendEachNotificationOnceOutsideTransactionAndApplyBackoff() throws Exception {
        String key1 = "S15_A:" + UUID.randomUUID();
        String key2 = "S15_B:" + UUID.randomUUID();
        notificationService.enqueue(cmd(key1, NotificationPriority.NORMAL));
        notificationService.enqueue(cmd(key2, NotificationPriority.NORMAL));

        AtomicInteger sendCount = new AtomicInteger(0);
        AtomicBoolean txActiveDuringSend = new AtomicBoolean(false);
        MessageSender slowCountingSender = n -> {
            if (TransactionSynchronizationManager.isActualTransactionActive()) {
                txActiveDuringSend.set(true);
            }
            sendCount.incrementAndGet();
            try {
                Thread.sleep(150);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        };

        NotificationSenderJob job1 = new NotificationSenderJob(
                notificationRepository, slowCountingSender, notificationSseService,
                notificationMapper, transactionManager, 3, 50);
        NotificationSenderJob job2 = new NotificationSenderJob(
                notificationRepository, slowCountingSender, notificationSseService,
                notificationMapper, transactionManager, 3, 50);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch go = new CountDownLatch(1);
            Future<?> f1 = pool.submit(() -> {
                await(go);
                job1.dispatchDueNotifications();
            });
            Future<?> f2 = pool.submit(() -> {
                await(go);
                job2.dispatchDueNotifications();
            });
            go.countDown();
            f1.get(10, TimeUnit.SECONDS);
            f2.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }

        assertThat(sendCount.get()).isEqualTo(2);
        assertThat(txActiveDuringSend.get()).isFalse();

        // Verify exponential backoff on failure
        assertThat(NotificationSenderJob.computeBackoff(1)).isEqualTo(Duration.ofMinutes(1));
        assertThat(NotificationSenderJob.computeBackoff(2)).isEqualTo(Duration.ofMinutes(5));
        assertThat(NotificationSenderJob.computeBackoff(3)).isEqualTo(Duration.ofMinutes(15));

        String failKey = "S15_FAIL:" + UUID.randomUUID();
        Notification failing = notificationService.enqueue(cmd(failKey, NotificationPriority.NORMAL)).orElseThrow();
        MessageSender alwaysFails = n -> {
            throw new RuntimeException("SMTP down");
        };
        NotificationSenderJob failJob = new NotificationSenderJob(
                notificationRepository, alwaysFails, notificationSseService,
                notificationMapper, transactionManager, 3, 50);

        Instant before = Instant.now();
        failJob.dispatchSingle(failing.getId());
        Notification afterFirstFail = notificationRepository.findById(failing.getId()).orElseThrow();
        assertThat(afterFirstFail.getStatus()).isEqualTo(NotificationStatus.PENDING);
        assertThat(afterFirstFail.getAttempts()).isEqualTo(1);
        assertThat(afterFirstFail.getNextAttemptAt()).isAfter(before.plusSeconds(50));
        assertThat(afterFirstFail.getLastError()).contains("SMTP down");
    }

    @Test
    void s24_notificationsListAcceptsSortWithoutDuplicateOrderBy() throws Exception {
        notificationService.enqueue(cmd("S24_1:" + UUID.randomUUID(), NotificationPriority.NORMAL));
        mockMvc.perform(get("/api/v1/notifications?sort=createdAt,desc")
                        .header("Authorization", TestTokens.bearer("STAFF", "staff@example.test")))
                .andExpect(status().isOk());
    }

    private static NotificationService.EnqueueCommand cmd(String dedupeKey, NotificationPriority priority) {
        return new NotificationService.EnqueueCommand(
                NotificationChannel.IN_APP,
                "STAFF",
                "Staff",
                null,
                null,
                "TEST_TPL",
                "Title",
                "Body",
                priority,
                "TEST",
                UUID.randomUUID(),
                dedupeKey,
                Instant.now().minusSeconds(1)
        );
    }

    private static boolean isMailpitReachable() {
        try {
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
            HttpRequest req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:8025/api/v1/messages"))
                    .timeout(Duration.ofSeconds(1)).GET().build();
            return client.send(req, HttpResponse.BodyHandlers.discarding()).statusCode() == 200;
        } catch (Exception ex) {
            return false;
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
