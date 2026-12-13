#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintAsyncActionBase.h"
#include "TGGitHubIntegration.generated.h"

USTRUCT(BlueprintType)
struct FGitHubCommitInfo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString SHA;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Message;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Branch;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    bool bSuccess;
};

USTRUCT(BlueprintType)
struct FGitHubPRInfo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    int32 PRNumber;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Title;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString State; // OPEN, CLOSED, MERGED

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString Branch;

    UPROPERTY(EditAnywhere, BlueprintReadWrite)
    FString MergeStatus;
};

UCLASS()
class TGGAISTUDIO_API TTGitHubIntegration : public UObject
{
    GENERATED_BODY()

public:
    // Singleton access
    static TTGitHubIntegration& Get();

    // Create a commit
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    FGitHubCommitInfo CreateCommit(const FString& Message, const FString& Branch = TEXT("main"));

    // Create a pull request
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    FGitHubPRInfo CreatePR(const FString& Title, const FString& Body, const FString& BaseBranch = TEXT("main"), const FString& HeadBranch = TEXT("feature"));

    // Verify CI status
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    bool VerifyCI(const FString& SHA);

    // Rollback to previous commit
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    bool Rollback(const FString& TargetSHA);

    // Get recent commits
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    TArray<FGitHubCommitInfo> GetRecentCommits(int32 Count = 10);

    // Get open PRs
    UFUNCTION(BlueprintCallable, Category="TGG|GitHub")
    TArray<FGitHubPRInfo> GetOpenPRs();

private:
    TTGitHubIntegration();
    ~TTGitHubIntegration();

    // Prevent copying
    TTGitHubIntegration(const TTGitHubIntegration&) = delete;
    TTGitHubIntegration& operator=(const TTGitHubIntegration&) = delete;

    // Git operations (simulated for this integration)
    FString GitExecPath;
};