import zipfile
import os
import pathlib

# Directories to skip entirely
SKIP_DIRS = {
    'node_modules', '.git', '.cache', '.local', '.upm', '.pythonlibs',
    'dist', '.pnpm', '.turbo', 'coverage', '.vite', '.next', 'build', 'out',
    'tmp', '.tmp', '__pycache__', '.pytest_cache', '.mypy_cache', '.egg-info'
}

# File extensions to skip
SKIP_EXTS = {'.log', '.tmp', '.lock', '.sqlite', '.sqlite3', '.db'}

workspace = pathlib.Path('/home/runner/workspace')
output_path = '/home/runner/workspace_export.zip'

total_files = 0
included_files = 0

with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(workspace):
        # Skip directories in SKIP_DIRS
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]

        for file in files:
            ext = os.path.splitext(file)[1].lower()
            if ext in SKIP_EXTS:
                continue

            file_path = os.path.join(root, file)
            arcname = os.path.relpath(file_path, '/home/runner')

            try:
                zf.write(file_path, arcname)
                included_files += 1
                if included_files % 500 == 0:
                    print(f"Added {included_files} files...")
            except Exception as e:
                print(f"Warning: could not add {file_path}: {e}")

            total_files += 1

print(f"\nDone! Total: {total_files}, Included: {included_files}")
print(f"Output: {output_path}")

# Check size
size = os.path.getsize(output_path)
print(f"Size: {size / 1024 / 1024:.1f} MB")
