"""API and data tests; run against an isolated SQLite database."""
import os
import tempfile
import unittest

# Set the test database before importing the application.
_tmp = tempfile.TemporaryDirectory()
os.environ['DATABASE_URL'] = f'sqlite:///{_tmp.name}/medtrack.sqlite'
from fastapi.testclient import TestClient
from app.database import Base, engine
from app.main import app

class ApiTest(unittest.TestCase):
    def setUp(self):
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        self.client = TestClient(app)
        self.payload = {'name':'Препарат А','dosage':'1 таблетка','instructions':'Тест',
                        'start_date':'2026-12-01','end_date':'2026-12-03','schedule':['08:00','20:00']}
    def create(self):
        r=self.client.post('/medications',json=self.payload)
        self.assertEqual(r.status_code,201,r.text)
        return r.json()
    def logs(self):
        return self.client.get('/intakes',params={'start':'2026-12-01','end':'2026-12-03'}).json()
    def mark(self,row,status,now='2026-12-01T10:00:00'):
        return self.client.patch(f"/intakes/{row['id']}",json={'status':status,'now':now})
    def test_create_and_expand_schedule(self):
        med=self.create()
        self.assertEqual(len(self.logs()),6)
        self.assertEqual(self.client.get('/medications').json()[0]['id'],med['id'])
    def test_validation(self):
        for changes in [{'name':'  '},{'end_date':'2026-11-30'},{'schedule':['25:99']},{'schedule':[]}]:
            self.assertEqual(self.client.post('/medications',json={**self.payload,**changes}).status_code,422)
    def test_edit_before_mark_and_delete(self):
        med=self.create(); url=f"/medications/{med['id']}"
        self.assertEqual(self.client.put(url,json={**self.payload,'schedule':['09:00']}).status_code,200)
        self.assertEqual(len(self.logs()),3)
        self.assertEqual(self.client.delete(url).status_code,204)
        self.assertEqual(self.logs(),[])
    def test_mark_and_keep_history(self):
        med=self.create(); row=self.logs()[0]
        self.assertEqual(self.mark(row,'taken').status_code,200)
        self.assertEqual(self.logs()[0]['taken_at'],'2026-12-01T10:00:00')
        self.assertEqual(self.client.delete(f"/medications/{med['id']}").status_code,409)
        self.assertEqual(self.client.put(f"/medications/{med['id']}",json=self.payload).status_code,409)
    def test_future_and_reset(self):
        self.create(); first,second,third,*_=self.logs()
        self.assertEqual(self.mark(second,'missed').status_code,422)
        self.assertEqual(self.mark(third,'taken').status_code,422)
        self.assertEqual(self.mark(first,'missed').status_code,200)
        self.assertEqual(self.mark(first,'pending').json()['taken_at'],None)
    def test_analytics_excludes_future(self):
        self.create(); first,second,*_=self.logs()
        self.mark(first,'taken')
        r=self.client.get('/analytics',params={'start':'2026-12-01','end':'2026-12-03','now':'2026-12-01T10:00:00'}).json()
        self.assertEqual((r['planned'],r['taken'],r['rate']),(1,1,100.0))
        self.assertEqual(r['daily'][1]['rate'],None)
        self.mark(second,'missed','2026-12-01T21:00:00')
        r=self.client.get('/analytics',params={'start':'2026-12-01','end':'2026-12-03','now':'2026-12-02T10:00:00'}).json()
        self.assertEqual((r['planned'],r['taken'],r['missed'],r['unmarked'],r['rate']),(3,1,1,1,33.3))
    def test_empty_analytics_and_invalid_range(self):
        r=self.client.get('/analytics',params={'start':'2026-12-01','end':'2026-12-01','now':'2026-12-01T10:00:00'}).json()
        self.assertIsNone(r['rate'])
        self.assertEqual(self.client.get('/intakes',params={'start':'2026-12-03','end':'2026-12-01'}).status_code,422)
    def test_404(self):
        self.assertEqual(self.client.delete('/medications/999').status_code,404)
        self.assertEqual(self.client.patch('/intakes/999',json={'status':'taken','now':'2026-12-01T10:00:00'}).status_code,404)

if __name__ == '__main__': unittest.main()
