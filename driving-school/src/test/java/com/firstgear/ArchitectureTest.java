package com.firstgear;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

/**
 * Enforces modular monolith boundaries (section 3.3, AR2):
 * each module may depend only on itself and com.firstgear.shared.
 */
@AnalyzeClasses(packages = "com.firstgear", importOptions = ImportOption.DoNotIncludeTests.class)
public class ArchitectureTest {

    @ArchTest
    static final ArchRule sharedMustNotDependOnModules = noClasses()
            .that().resideInAPackage("..shared..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..fleet..", "..finance..", "..training..");

    @ArchTest
    static final ArchRule learnerMustNotDependOnOtherModules = noClasses()
            .that().resideInAPackage("..learner..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..fleet..", "..finance..", "..training..");

    @ArchTest
    static final ArchRule fleetMustNotDependOnOtherModules = noClasses()
            .that().resideInAPackage("..fleet..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..finance..", "..training..");

    @ArchTest
    static final ArchRule financeMustNotDependOnOtherModules = noClasses()
            .that().resideInAPackage("..finance..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..fleet..", "..training..");

    @ArchTest
    static final ArchRule trainingApiMustStayStandalone = noClasses()
            .that().resideInAPackage("..training.api..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..fleet..", "..finance..",
                    "..training.schedule..", "..training.progress..");

    @ArchTest
    static final ArchRule trainingScheduleMustNotDependOnOtherModules = noClasses()
            .that().resideInAPackage("..training.schedule..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..fleet..", "..finance..", "..training.progress..")
            .allowEmptyShould(true);

    @ArchTest
    static final ArchRule trainingProgressMustNotDependOnOtherModules = noClasses()
            .that().resideInAPackage("..training.progress..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "..learner..", "..fleet..", "..finance..", "..training.schedule..")
            .allowEmptyShould(true);
}
