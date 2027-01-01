import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('runner','scripts/verify-libraries.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class Verification(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        state = patch.object(runner, 'STATE', Path(tmp.name))
        state.start()
        self.addCleanup(state.stop)

    def test_budget_is_reserved_before_dispatch_and_survives_restart(self):
        first = runner.Budget(1,2)
        first.reserve()
        with self.assertRaises(SystemExit):
            first.reserve()
        runner.Budget(1,2).reserve()
        with self.assertRaises(SystemExit):
            runner.Budget(1,2).reserve()

    def test_interrupted_and_cached(self):
        budget = runner.Budget(1,1)
        (runner.STATE/'pending').touch()
        with patch.object(runner,'pilot',return_value='[]'):
            runner.drain('community','0.0.30',{},budget)
        with self.assertRaises(RuntimeError):
            budget.reserve()
        self.assertEqual(budget.used,0)

    def test_deferred_progress_and_repo_batch(self):
        budget = runner.Budget(2,2)
        with patch.object(runner,'pilot',side_effect=['["a","b"]',
                subprocess.CalledProcessError(3,'pilot'),'["b"]','','[]']) as pilot:
            runner.drain('community','0.0.30',{'a':'x/y','b':'x/y'},budget)
            pilot.assert_any_call('live','community','x/y','--max-vms','1','0.0.30')
        self.assertEqual(budget.used,2)

    def test_no_progress(self):
        with patch.object(runner,'pilot',side_effect=['1','','1']):
            with self.assertRaises(RuntimeError):
                runner.drain('official','0.0.30',{},runner.Budget(2,2))

    def test_classification_does_not_grant_execution(self):
        package = {'id':'x','official':False,'repo':'a/b','versions':[]}
        audit = {'rows':[{'id':'x','eligible':False}]}
        self.assertEqual(runner.inventory(audit,{'packages':[package]},[]),({},{}))
        with self.assertRaises(ValueError):
            runner.inventory(audit,{'packages':[package]},['x'])

    def test_existing_index_without_pin(self):
        package = {'id':'csv','official':True,'versions':[{'tag':'v0.0.30'}]}
        audit = {'rows':[{'id':'csv','eligible':True,'stale':False,'excluded':False}]}
        releases,_ = runner.inventory(audit,{'packages':[package]},[])
        self.assertEqual(releases,{'0.0.30':1})


if __name__ == '__main__':
    unittest.main()
