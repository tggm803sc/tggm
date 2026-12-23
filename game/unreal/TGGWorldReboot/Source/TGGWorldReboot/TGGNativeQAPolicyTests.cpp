#if WITH_DEV_AUTOMATION_TESTS
#include "Misc/AutomationTest.h"
#include "TGGNativeQAPolicy.h"
#include "TGGV025WorkstationNativePatchSubsystem.h"
#include "TGGV027AutomationCleanupSubsystem.h"
#include "TGGAutoCoreRecoverySubsystem.h"
#include "TGGStudioOSBootstrapSubsystem.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTGGNativeQAOptInTest,
    "TGG.Native.Startup.ExplicitOptIn",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTGGNativeQAOptInTest::RunTest(const FString& Parameters)
{
    TestFalse(TEXT("Ordinary startup"), TGGNativeQA::IsRequested(TEXT("")));
    TestFalse(TEXT("Movement flag alone is insufficient"), TGGNativeQA::IsRequested(TEXT("-TGGMovementQA")));
    TestTrue(TEXT("Explicit native QA flag"), TGGNativeQA::IsRequested(TEXT("-TGGNativeQA -TGGMovementQA")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTGGNativeOperatorIsolationTest,
    "TGG.Native.Startup.OperatorIsolation",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTGGNativeOperatorIsolationTest::RunTest(const FString& Parameters)
{
    TestFalse(TEXT("No workstation patch subsystem"), GetDefault<UTGGV025WorkstationNativePatchSubsystem>()->ShouldCreateSubsystem(nullptr));
    TestFalse(TEXT("No workstation cleanup subsystem"), GetDefault<UTGGV027AutomationCleanupSubsystem>()->ShouldCreateSubsystem(nullptr));
    TestFalse(TEXT("No service recovery subsystem"), GetDefault<UTGGAutoCoreRecoverySubsystem>()->ShouldCreateSubsystem(nullptr));
    TestFalse(TEXT("No bootstrap installer subsystem"), GetDefault<UTGGStudioOSBootstrapSubsystem>()->ShouldCreateSubsystem(nullptr));
    return true;
}
#endif
