# test_upload.py
import requests
import os

# Configuration
BASE_URL = "http://localhost:8000/api"
SESSION = requests.Session()

def test_upload():
    # 1. Login
    login_data = {
        "username": "votre_etudiant",
        "password": "votre_mot_de_passe"
    }
    
    response = SESSION.post(f"{BASE_URL}/users/login/", json=login_data)
    print("Login:", response.status_code, response.json())
    
    # 2. Upload un fichier test
    files = {
        'file': ('test.pdf', open('test.pdf', 'rb'), 'application/pdf')
    }
    data = {
        'document_type': 'identity'
    }
    
    response = SESSION.post(f"{BASE_URL}/users/documents/", files=files, data=data)
    print("Upload:", response.status_code, response.json())

if __name__ == "__main__":
    test_upload()