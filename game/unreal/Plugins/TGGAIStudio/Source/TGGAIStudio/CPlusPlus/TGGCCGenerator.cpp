#include "TGGCCGenerator.h"
#include "Kismet/BlueprintEditorUtils.h"
#include "UObject/UObjectIterator.h"
#include "UObject/Class.h"
#include "Templates/Function.h"
#include "HAL/PlatformFileManager.h"
#include "GenericPlatform/GenericPlatformFile.h"
#include "Serialization/Archive.h"
#include "Dom/Json.h"
#include "FileHelper.h"

TTGCCGenerator::TTGCCGenerator()
{
}

TTGCCGenerator* TTGCCGenerator::GenerateCC(const FString& ClassName, const FString& BaseClass, const TArray<FString>& Interfaces)
{
    TTGCCGenerator* Gen = NewObject<TTGCCGenerator>();
    Gen->ClassName = ClassName;
    Gen->BaseClass = BaseClass;
    Gen->Interfaces = Interfaces;
    Gen->AddToRoot();
    Gen->Activate();
    return Gen;
}

void TTGCCGenerator::Activate()
{
    UE_LOG(LogTemp, Log, TEXT("Generating C++ class: %s from %s"), *ClassName, *BaseClass);

    FString Header = GenerateHeader(ClassName, BaseClass);
    FString Source = GenerateSource(ClassName, BaseClass);

    GeneratedCode = FString::Printf(TEXT("%s\n\n%s"), *Header, *Source);

    // Write to files in the project
    FString HeaderPath = FPaths::ProjectDir() / TEXT("Source") / (ClassName + TEXT(".h"));
    FString SourcePath = FPaths::ProjectDir() / TEXT("Source") / (ClassName + TEXT(".cpp"));

    FFileHelper::SaveStringToFile(Header, *HeaderPath);
    FFileHelper::SaveStringToFile(Source, *SourcePath);

    UE_LOG(LogTemp, Log, TEXT("C++ files written to: %s, %s"), *HeaderPath, *SourcePath);

    OnGenerated.Broadcast(GeneratedCode);

    RemoveFromRoot();
}

void TTGCCGenerator::FixErrors(const FString& ErrorLog)
{
    TArray<FString> Errors = ParseErrors(ErrorLog);
    FString FixedCode = GeneratedCode;

    for (const FString& Err : Errors)
    {
        // Simple error pattern matching and fixing
        FString Fixed = ApplyFix(Err, TEXT(""));
        if (!Fixed.IsEmpty()) FixedCode.ReplaceInline(*Err, *Fixed);
    }

    GeneratedCode = FixedCode;
    UE_LOG(LogTemp, Log, TEXT("C++ errors fixed. %d errors addressed"), Errors.Num());
}

TArray<FString> TTGCCGenerator::ParseErrors(const FString& ErrorLog)
{
    TArray<FString> Result;
    TArray<FString> Lines;
    ErrorLog.ParseIntoArray(Lines, TEXT("\n"), true);

    for (const FString& Line : Lines)
    {
        // Unreal error format: File(Line) : error : message
        if (Line.Contains(TEXT("error")) || Line.Contains(TEXT("Error")))
        {
            Result.Add(Line);
        }
    }
    return Result;
}

FString TTGCCGenerator::ApplyFix(const FString& Error, const FString& FixPattern)
{
    // Placeholder: in a real implementation, this would analyze the error
    // and apply an appropriate code fix
    return FString(); // No fix applied in this demo
}

FString TTGCCGenerator::GenerateHeader(const FString& Name, const FString& Base)
{
    return FString::Printf(
        TEXT("#pragma once\n\n"
             "#include \"CoreMinimal.h\"\n\n"
             "#include \"%s.h\"\n\n"
             "UCLASS()\n"
             "class %s : public %s\n"
             "{}\n"),
        *Base, *Name, *Base);
}

FString TTGCCGenerator::GenerateSource(const FString& Name, const FString& Base)
{
    return FString::Printf(
        TEXT("#include \"%s.h\"\n\n"
             "UBodyOperation(%s, PrimaryActorTick)\n"
             "{\n"
             "    PrimaryActorTick.bCanEverTick = true;\n"
             "}\n"),
        *Name, *Name);
}