import unreal, os, glob

drop_dir = r"C:\Users\mjaco\tggm\world\public\models\unreal"
glb_files = glob.glob(os.path.join(drop_dir, "*.glb"))
if glb_files:
    tasks = []
    for path in glb_files:
        t = unreal.AssetImportTask()
        t.filename = path
        t.destination_path = "/Game/TGG/Imported"
        t.automated = True
        t.save = True
        tasks.append(t)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
    print(f"Imported {len(tasks)} GLB assets into /Game/TGG/Imported!")
else:
    print("No .glb files in drop folder yet - ready for Unreal assets.")
