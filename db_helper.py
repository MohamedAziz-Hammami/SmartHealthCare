import os
import sys
import json
import subprocess

# --- Auto-install pymongo if not present ---
try:
    import pymongo
    from bson import json_util
except ImportError:
    print("Dependencies missing. Installing 'pymongo' automatically...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "pymongo"])
    import pymongo
    from bson import json_util

DB_NAME = "smarthealthcare"
BACKUP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "db-backup")

def export_db():
    print(f"Connecting to local MongoDB to export database '{DB_NAME}'...")
    try:
        client = pymongo.MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=2000)
        # Check connection
        client.server_info()
    except Exception as e:
        print(f"Error: Could not connect to MongoDB on localhost:27017. Make sure MongoDB is running.")
        print(e)
        return

    db = client[DB_NAME]
    collections = db.list_collection_names()
    
    # Filter out system collections
    collections = [c for c in collections if not c.startswith("system.")]

    if not collections:
        print(f"No collections found in database '{DB_NAME}'. Nothing to export.")
        return

    if not os.path.exists(BACKUP_DIR):
        os.makedirs(BACKUP_DIR)

    print(f"Found {len(collections)} collections to export...")
    for col_name in collections:
        col = db[col_name]
        documents = list(col.find())
        
        backup_file = os.path.join(BACKUP_DIR, f"{col_name}.json")
        with open(backup_file, "w", encoding="utf-8") as f:
            # Use json_util to serialize MongoDB specific types like ObjectIds, Dates, etc.
            f.write(json_util.dumps(documents, indent=2))
        print(f"  [OK] Exported '{col_name}' ({len(documents)} docs) to {os.path.basename(backup_file)}")

    print(f"\nSuccess! Entire database exported to: {BACKUP_DIR}")
    print("You can zip and share this folder with the project.")

def import_db():
    if not os.path.exists(BACKUP_DIR):
        print(f"Error: Backup directory not found at '{BACKUP_DIR}'")
        return

    print(f"Connecting to local MongoDB to restore database '{DB_NAME}'...")
    try:
        client = pymongo.MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=2000)
        client.server_info()
    except Exception as e:
        print(f"Error: Could not connect to MongoDB on localhost:27017. Make sure MongoDB is running.")
        print(e)
        return

    db = client[DB_NAME]
    files = [f for f in os.listdir(BACKUP_DIR) if f.endswith(".json")]

    if not files:
        print("No json backup files found in backup directory.")
        return

    print(f"Found {len(files)} collection files to restore...")
    for file_name in files:
        col_name = os.path.splitext(file_name)[0]
        col = db[col_name]
        
        # Clear collection before importing to avoid duplicate key errors
        col.drop()

        file_path = os.path.join(BACKUP_DIR, file_name)
        with open(file_path, "r", encoding="utf-8") as f:
            documents = json_util.loads(f.read())
            
        if documents:
            col.insert_many(documents)
        print(f"  [OK] Restored '{col_name}' ({len(documents)} docs)")

    print(f"\nSuccess! Database '{DB_NAME}' restored successfully on this PC.")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Backup or restore MongoDB database for Smart Healthcare.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--export", action="store_true", help="Export entire local database to JSON files")
    group.add_argument("--import", dest="import_db", action="store_true", help="Import JSON files back into local database")

    args = parser.parse_args()

    if args.export:
        export_db()
    elif args.import_db:
        import_db()
