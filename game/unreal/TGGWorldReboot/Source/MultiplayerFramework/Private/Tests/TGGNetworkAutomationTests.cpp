#if WITH_DEV_AUTOMATION_TESTS

#include "Misc/AutomationTest.h"
#include "TGGNetworkAssertions.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
    FTGGFiniteDirectionTest,
    "TGG.Network.Assertions.FiniteDirection",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTGGFiniteDirectionTest::RunTest(const FString& Parameters)
{
    TestTrue(TEXT("forward vector is accepted"),
        TGGNetAssert::RequireFiniteDirection(FVector(1.0, 0.0, 0.0), TEXT("Automation")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
    FTGGPositiveQuantityTest,
    "TGG.Network.Assertions.PositiveQuantity",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTGGPositiveQuantityTest::RunTest(const FString& Parameters)
{
    TestTrue(TEXT("positive quantity is accepted"),
        TGGNetAssert::RequirePositive(1, TEXT("Automation")));
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
    FTGGRangeTest,
    "TGG.Network.Assertions.Range",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTGGRangeTest::RunTest(const FString& Parameters)
{
    TestTrue(TEXT("point within range is accepted"),
        TGGNetAssert::RequireRange(FVector::ZeroVector, FVector(100,0,0), 250.0f, TEXT("Automation")));
    return true;
}

#endif
