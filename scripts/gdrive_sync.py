"""Google Drive Sync Helper for Mahmoud Qutb Systems (aeatf20@gmail.com)."""
import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVICE_ACCOUNT_FILE = os.environ.get("GDRIVE_CREDENTIALS_PATH", os.path.join(ROOT_DIR, "credentials.json"))
FOLDER_ID = os.environ.get("GDRIVE_FOLDER_ID", "").strip()
SCOPES = ["https://www.googleapis.com/auth/drive"]


def main():
    if not os.path.exists(SERVICE_ACCOUNT_FILE):
        print(f"MISSING_CREDENTIALS: ضع ملف credentials.json في المسار: {SERVICE_ACCOUNT_FILE}", file=sys.stderr)
        sys.exit(2)

    from google.oauth2 import service_account
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload

    creds = service_account.Credentials.from_service_account_file(SERVICE_ACCOUNT_FILE, scopes=SCOPES)
    service = build("drive", "v3", credentials=creds)

    def upload_file(file_path, file_name=None, mime_type="application/octet-stream"):
        meta = {"name": file_name or os.path.basename(file_path)}
        if FOLDER_ID:
            meta["parents"] = [FOLDER_ID]
        media = MediaFileUpload(file_path, mimetype=mime_type, resumable=True)
        uploaded = service.files().create(body=meta, media_body=media, fields="id,name,webViewLink").execute()
        print(f"UPLOADED: {uploaded.get('name')} | ID={uploaded.get('id')}")
        return uploaded

    def list_files():
        query = f"'{FOLDER_ID}' in parents and trashed = false" if FOLDER_ID else "trashed = false"
        results = service.files().list(q=query, fields="files(id, name, mimeType)", pageSize=30).execute()
        files = results.get("files", [])
        print(f"FOUND_FILES={len(files)}")
        for f in files:
            print(f"- {f['name']} ({f['id']})")
        return files

    if len(sys.argv) >= 3 and sys.argv[1] == "upload":
        upload_file(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
    else:
        list_files()


if __name__ == "__main__":
    main()
