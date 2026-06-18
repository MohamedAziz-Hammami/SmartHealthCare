package com.smarthealthcare1.backend.config;

import com.mongodb.client.MongoCollection;
import com.mongodb.client.model.Filters;
import com.mongodb.client.model.Updates;
import org.bson.Document;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Component
public class UserDataMigrationRunner implements ApplicationRunner {

    private static final String LEGACY_COLLECTION = "users";
    private static final String TARGET_COLLECTION = "utilisateurs";
    private static final Pattern BCRYPT_PATTERN =
            Pattern.compile("^\\$2[aby]\\$\\d{2}\\$[./A-Za-z0-9]{53}$");

    private final MongoTemplate mongoTemplate;
    private final PasswordEncoder passwordEncoder;

    public UserDataMigrationRunner(MongoTemplate mongoTemplate, PasswordEncoder passwordEncoder) {
        this.mongoTemplate = mongoTemplate;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        migrateLegacyUsersToUtilisateurs();
        normalizeRoleAndStatutInUtilisateurs();
        hashLegacyPasswordsInUtilisateurs();
        resetAllBans();
    }

    private void migrateLegacyUsersToUtilisateurs() {
        if (!mongoTemplate.collectionExists(LEGACY_COLLECTION)) {
            return;
        }

        List<Document> legacyUsers = mongoTemplate
                .getCollection(LEGACY_COLLECTION)
                .find()
                .into(new ArrayList<>());

        if (legacyUsers.isEmpty()) {
            return;
        }

        MongoCollection<Document> targetCollection = mongoTemplate.getCollection(TARGET_COLLECTION);

        for (Document legacyUser : legacyUsers) {
            Object id = legacyUser.get("_id");

            if (id == null) {
                targetCollection.insertOne(new Document(legacyUser));
                continue;
            }

            Document alreadyExists = targetCollection.find(Filters.eq("_id", id)).first();
            if (alreadyExists == null) {
                targetCollection.insertOne(new Document(legacyUser));
            }
        }
    }

    private void hashLegacyPasswordsInUtilisateurs() {
        if (!mongoTemplate.collectionExists(TARGET_COLLECTION)) {
            return;
        }

        MongoCollection<Document> targetCollection = mongoTemplate.getCollection(TARGET_COLLECTION);
        List<Document> users = targetCollection.find().into(new ArrayList<>());

        for (Document user : users) {
            Object id = user.get("_id");
            String motDePasse = user.getString("motDePasse");

            if (id == null || motDePasse == null || motDePasse.isBlank() || isBcrypt(motDePasse)) {
                continue;
            }

            targetCollection.updateOne(
                    Filters.eq("_id", id),
                    Updates.set("motDePasse", passwordEncoder.encode(motDePasse))
            );
        }
    }

    private boolean isBcrypt(String password) {
        return BCRYPT_PATTERN.matcher(password).matches();
    }

    private void normalizeRoleAndStatutInUtilisateurs() {
        if (!mongoTemplate.collectionExists(TARGET_COLLECTION)) {
            return;
        }

        MongoCollection<Document> targetCollection = mongoTemplate.getCollection(TARGET_COLLECTION);
        List<Document> users = targetCollection.find().into(new ArrayList<>());

        for (Document user : users) {
            Object id = user.get("_id");
            if (id == null) {
                continue;
            }

            String role = user.getString("role");
            String statut = user.getString("statut");

            if (role != null && !role.isBlank()) {
                String normalizedRole = role.trim().toUpperCase();
                if (!normalizedRole.equals(role)) {
                    targetCollection.updateOne(
                            Filters.eq("_id", id),
                            Updates.set("role", normalizedRole)
                    );
                }
            }

            if (statut != null && !statut.isBlank()) {
                String normalizedStatut = statut.trim().toUpperCase();
                if (!normalizedStatut.equals(statut)) {
                    targetCollection.updateOne(
                            Filters.eq("_id", id),
                            Updates.set("statut", normalizedStatut)
                    );
                }
            }
        }
    }

    private void resetAllBans() {
        if (!mongoTemplate.collectionExists(TARGET_COLLECTION)) {
            return;
        }

        MongoCollection<Document> targetCollection = mongoTemplate.getCollection(TARGET_COLLECTION);

        // Reset all "BLOQUE" statuses to "ACTIF"
        targetCollection.updateMany(
                Filters.eq("statut", "BLOQUE"),
                Updates.set("statut", "ACTIF")
        );

        // Reset all absence counts to 0
        targetCollection.updateMany(
                Filters.exists("absencesNonJustifiees"),
                Updates.set("absencesNonJustifiees", 0)
        );

        // Clear all blocking dates
        targetCollection.updateMany(
                Filters.exists("dateFinBlocage"),
                Updates.set("dateFinBlocage", null)
        );
    }
}