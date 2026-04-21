def test_import_app():
    from api.main import app

    assert app.title == "SocialOrbit"
