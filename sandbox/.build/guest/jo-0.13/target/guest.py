# Generated Python code


def sandbox_guest_runTask(__ctx):
    tables = jo_py_runtime_ParamSupport_getParam(__ctx, _param_sandbox_api_sql).allowedTables()
    return jo_println("Accessible tables: " + tables.join(", ", sandbox_guest_runTask_D_lambda()), __ctx)

class sandbox_guest_runTask_D_lambda:
    def __init__(self):
        self

    def show(self, p0):
        return p0

def jo_print(s, __ctx):
    return jo_py_runtime_ParamSupport_getParam(__ctx, _param_jo_IO_stdout)(s)

def jo_println(s, __ctx):
    jo_print(s, __ctx)
    return jo_print(chr(10), __ctx)

def jo____():
    raise Exception("not implemented")

def jo_assert(cond, error):
    if not cond:
        raise Exception(error())
    else:
        pass
        _temp = None

    return _temp

def jo_compile_namedArg(name, value):
    return value

def jo_String_D__bang_eq(this, other):
    return not this == other

def jo_String_D_compareTo(this, other):
    left = jo_py_runtime_StringOps_iterator(this)
    right = jo_py_runtime_StringOps_iterator(other)
    result = 0
    done = False

    while left.hasNext() and right.hasNext() and not done:
        c1 = left.next()
        c2 = right.next()

        if c1 != c2:
            result = c1 - c2
            done = True
        else:
            pass

    if done:
        _temp2 = result
    else:
        if left.hasNext():
            delta = 0

            while left.hasNext():
                left.next()
                delta = delta + 1

            _temp1 = delta
        else:
            if right.hasNext():
                delta1 = 0

                while right.hasNext():
                    right.next()
                    delta1 = delta1 - 1

                _temp = delta1
            else:
                _temp = 0

            _temp1 = _temp

        _temp2 = _temp1

    return _temp2

def jo_String_D_startsWith(this, prefix):
    pLen = len(prefix)
    return pLen <= len(this) and this.find(prefix, min(max(0, 0), len(this))) == 0

def jo_String_D_trim(this):
    iter1 = jo_py_runtime_StringOps_iterator(this)
    i = 0
    start = -1
    stop = 0

    while iter1.hasNext():
        ch = iter1.next()

        if ch > 32:
            if start < 0:
                start = i
            else:
                pass

            stop = i + 1
        else:
            pass

        i = i + 1

    return "" if start < 0 else (this if start == 0 and stop == i else this[start:start + stop - start])

def jo_String_D_split(this, separator):
    sepLen = len(separator)

    if sepLen == 0:
        _temp = jo_List_empty()._plus(this)
    else:
        sLen = len(this)
        parts = jo_List_empty()
        start = 0
        i = this.find(separator, min(max(0, 0), len(this)))

        while i >= 0:
            parts = parts._plus(this[start:start + i - start])
            start = i + sepLen
            i = this.find(separator, min(max(start, 0), len(this)))

        _temp = parts._plus(this[start:start + sLen - start])

    return _temp

def jo_None_D_impl(scrutinee):
    return True

class jo_None:
    pass

class jo_Some:
    def __init__(self, value):
        self.value = value
        self

def jo_Some_D_impl(scrutinee, result):
    _D_o = scrutinee
    value = _D_o.value
    jo_py_runtime_RefArray_set(result, 0, value)
    return True

def jo_Some1(value):
    return jo_Some(value)

def jo_List(elems):
    return elems

def jo_List_empty():
    arr = jo_py_runtime_RefArray_create(0)
    return jo_List1(jo_ListImpl_Leaf(arr), 0, 0)

class jo_List1:
    def __init__(self, root, size, depth):
        self.root = root
        self._size = size
        self._depth = depth
        self

    def size(self):
        return self._size

    def iterator(self):
        return jo_ListImpl_ListIterator(self)

    def get(self, i):
        if i < 0 or i >= self._size:
            jo_ListImpl_errorIndex(i)
        else:
            pass

        return jo_ListImpl_lookup(self.root, i, self._depth)

    def _plus(self, v):
        if self._size >> 5 * (self._depth + 1) > 0:
            newBranch = jo_ListImpl_newPath(self._depth, v)
            newChildren = jo_py_runtime_RefArray_create(2)
            jo_py_runtime_RefArray_set(newChildren, 0, self.root)
            jo_py_runtime_RefArray_set(newChildren, 1, newBranch)
            _temp4 = jo_List1(jo_ListImpl_Internal(newChildren), self._size + 1, self._depth + 1)
        else:
            scrutinee = jo_ListImpl_tryInsert(self.root, self._size, self._depth, v)

            if isinstance(scrutinee, jo_Some):
                resArray = jo_py_runtime_RefArray_create(1)

                if jo_Some_D_impl(scrutinee, resArray):
                    value = jo_py_runtime_RefArray_get(resArray, 0)
                    newRoot = value
                    _temp1 = True
                else:
                    _temp1 = False

                _temp2 = _temp1
            else:
                _temp2 = False

            if _temp2:
                _temp3 = jo_List1(newRoot, self._size + 1, self._depth)
            else:
                if jo_None_D_impl(scrutinee) if isinstance(scrutinee, jo_None) else False:
                    raise Exception("List: unexpected full trie")
                else:
                    _temp = jo_py_runtime_abort("Unhandled match at line 100")

                _temp3 = _temp

            _temp4 = _temp3

        return _temp4

    def select(self, pred):
        acc = jo_List(jo_List_empty())
        _D_iter = self.iterator()

        while _D_iter.hasNext():
            scrut = _D_iter.next()
            v = scrut

            if pred(v):
                acc = acc._plus(v)
            else:
                pass
        return acc

    def map(self, f):
        result = jo_List_empty()
        iter1 = self.iterator()

        while iter1.hasNext():
            result = result._plus(f(iter1.next()))

        return result

    def join(self, separator, elementShow):
        res = ""
        first = True
        iter1 = self.iterator()

        while iter1.hasNext():
            text = elementShow.show(iter1.next())

            if first:
                res = text
                first = False
            else:
                res = res + separator + text

        return res

    def exists(self, pred):
        qualify = False
        iter1 = self.iterator()

        while not qualify and iter1.hasNext():
            v = iter1.next()
            qualify = pred(v)

        return qualify

    def contains(self, value, eq):
        _temp = jo_List_D_contains_D_lambda(eq, value)
        return self.exists(lambda *args: _temp.apply(*args))

    def sort(self, ord1):
        if self._size <= 1:
            _temp = self
        else:
            arr = jo_py_runtime_RefArray_create(self._size)
            i = 0
            iter1 = self.iterator()

            while iter1.hasNext():
                jo_py_runtime_RefArray_set(arr, i, iter1.next())
                i = i + 1

            jo_Sorting_sortArray(arr, 0, self._size - 1, ord1)
            result = jo_List_empty()
            i = 0

            while i < self._size:
                result = result._plus(jo_py_runtime_RefArray_get(arr, i))
                i = i + 1

            _temp = result

        return _temp

    def sortBy(self, f, ord1):
        itemCompare = jo_List_D_sortBy_D_lambda(ord1, f)
        return self.sort(itemCompare)

class jo_List_D_contains_D_lambda:
    def __init__(self, eq, value):
        self.eq = eq
        self.value = value
        self

    def apply(self, x):
        eq = self.eq
        value = self.value
        return eq.equal(x, value)

class jo_List_D_sortBy_D_lambda:
    def __init__(self, ord1, f):
        self.ord = ord1
        self.f = f
        self

    def compare(self, a, b):
        ord1 = self.ord
        f = self.f
        return ord1.compare(f(a), f(b))

class jo_ListImpl_Internal1:
    def __init__(self, children):
        self.children = children
        self

def jo_ListImpl_Internal_D_impl(scrutinee, result):
    _D_o = scrutinee
    children = _D_o.children
    jo_py_runtime_RefArray_set(result, 0, children)
    return True

def jo_ListImpl_Internal(children):
    return jo_ListImpl_Internal1(children)

class jo_ListImpl_Leaf1:
    def __init__(self, values):
        self.values = values
        self

def jo_ListImpl_Leaf_D_impl(scrutinee, result):
    _D_o = scrutinee
    values = _D_o.values
    jo_py_runtime_RefArray_set(result, 0, values)
    return True

def jo_ListImpl_Leaf(values):
    return jo_ListImpl_Leaf1(values)

def jo_ListImpl_errorIndex(i):
    raise Exception("invalid index for list " + str(i))

class jo_ListImpl_ListIterator:
    def __init__(self, l):
        self.l = l
        self.i = 0
        self

    def hasNext(self):
        return self.l.size() > self.i

    def next(self):
        item = self.l.get(self.i)
        self.i = self.i + 1
        return item

def jo_ListImpl_lookup(node, i, depth):
    _node = node
    _i = i
    _depth = depth
    _tco_continue = True

    while _tco_continue:
        _tco_continue = False
        _tco_cap_node = _node
        _tco_cap_i = _i
        _tco_cap_depth = _depth
        if isinstance(_tco_cap_node, jo_ListImpl_Leaf1):
            resArray = jo_py_runtime_RefArray_create(1)

            if jo_ListImpl_Leaf_D_impl(_tco_cap_node, resArray):
                values = jo_py_runtime_RefArray_get(resArray, 0)
                values1 = values
                _temp = True
            else:
                _temp = False

            _temp1 = _temp
        else:
            _temp1 = False

        if _temp1:
            _tco_result = jo_py_runtime_RefArray_get(values1, _tco_cap_i & 31)
        else:
            if isinstance(_tco_cap_node, jo_ListImpl_Internal1):
                resArray1 = jo_py_runtime_RefArray_create(1)

                if jo_ListImpl_Internal_D_impl(_tco_cap_node, resArray1):
                    children = jo_py_runtime_RefArray_get(resArray1, 0)
                    children1 = children
                    _temp2 = True
                else:
                    _temp2 = False

                _temp3 = _temp2
            else:
                _temp3 = False

            if _temp3:
                idx = _tco_cap_i >> 5 * _tco_cap_depth & 31
                _node = jo_py_runtime_RefArray_get(children1, idx)
                _i = _tco_cap_i
                _depth = _tco_cap_depth - 1
                _tco_continue = True
                continue
            else:
                _tco_result = jo_py_runtime_abort("Unhandled match at line 411")

    return _tco_result

def jo_ListImpl_copyAppendT(arr, value):
    n = jo_py_runtime_RefArray_size(arr)
    res = jo_py_runtime_RefArray_create(n + 1)
    i = 0

    while i < n:
        jo_py_runtime_RefArray_set(res, i, jo_py_runtime_RefArray_get(arr, i))
        i = i + 1

    jo_py_runtime_RefArray_set(res, n, value)
    return res

def jo_ListImpl_copyAppendNode(arr, value):
    n = jo_py_runtime_RefArray_size(arr)
    res = jo_py_runtime_RefArray_create(n + 1)
    i = 0

    while i < n:
        jo_py_runtime_RefArray_set(res, i, jo_py_runtime_RefArray_get(arr, i))
        i = i + 1

    jo_py_runtime_RefArray_set(res, n, value)
    return res

def jo_ListImpl_copySetNode(arr, idx, value):
    n = jo_py_runtime_RefArray_size(arr)
    res = jo_py_runtime_RefArray_create(n)
    i = 0

    while i < n:
        jo_py_runtime_RefArray_set(res, i, jo_py_runtime_RefArray_get(arr, i))
        i = i + 1

    jo_py_runtime_RefArray_set(res, idx, value)
    return res

def jo_ListImpl_newPath(depth, value):
    if depth == 0:
        arr = jo_py_runtime_RefArray_create(1)
        jo_py_runtime_RefArray_set(arr, 0, value)
        _temp = jo_ListImpl_Leaf(arr)
    else:
        child = jo_ListImpl_newPath(depth - 1, value)
        arr1 = jo_py_runtime_RefArray_create(1)
        jo_py_runtime_RefArray_set(arr1, 0, child)
        _temp = jo_ListImpl_Internal(arr1)

    return _temp

def jo_ListImpl_tryInsert(node, newIdx, depth, value):
    if isinstance(node, jo_ListImpl_Leaf1):
        resArray2 = jo_py_runtime_RefArray_create(1)

        if jo_ListImpl_Leaf_D_impl(node, resArray2):
            values1 = jo_py_runtime_RefArray_get(resArray2, 0)
            values = values1
            _temp9 = True
        else:
            _temp9 = False

        _temp10 = _temp9
    else:
        _temp10 = False

    if _temp10:
        _temp11 = jo_Some1(jo_ListImpl_Leaf(jo_ListImpl_copyAppendT(values, value))) if jo_py_runtime_RefArray_size(values) < 32 else _singleton_jo_None
    else:
        if isinstance(node, jo_ListImpl_Internal1):
            resArray1 = jo_py_runtime_RefArray_create(1)

            if jo_ListImpl_Internal_D_impl(node, resArray1):
                children1 = jo_py_runtime_RefArray_get(resArray1, 0)
                children = children1
                _temp6 = True
            else:
                _temp6 = False

            _temp7 = _temp6
        else:
            _temp7 = False

        if _temp7:
            branchIdx = newIdx >> 5 * depth & 31

            if branchIdx < jo_py_runtime_RefArray_size(children):
                scrutinee = jo_ListImpl_tryInsert(jo_py_runtime_RefArray_get(children, branchIdx), newIdx, depth - 1, value)

                if isinstance(scrutinee, jo_Some):
                    resArray = jo_py_runtime_RefArray_create(1)

                    if jo_Some_D_impl(scrutinee, resArray):
                        value1 = jo_py_runtime_RefArray_get(resArray, 0)
                        newChild = value1
                        _temp2 = True
                    else:
                        _temp2 = False

                    _temp3 = _temp2
                else:
                    _temp3 = False

                if _temp3:
                    _temp4 = jo_Some1(jo_ListImpl_Internal(jo_ListImpl_copySetNode(children, branchIdx, newChild)))
                else:
                    if jo_None_D_impl(scrutinee) if isinstance(scrutinee, jo_None) else False:
                        if jo_py_runtime_RefArray_size(children) < 32:
                            sibling = jo_ListImpl_newPath(depth - 1, value)
                            _temp = jo_Some1(jo_ListImpl_Internal(jo_ListImpl_copyAppendNode(children, sibling)))
                        else:
                            _temp = _singleton_jo_None

                        _temp1 = _temp
                    else:
                        _temp1 = jo_py_runtime_abort("Unhandled match at line 490")

                    _temp4 = _temp1

                _temp5 = _temp4
            else:
                newBranch = jo_ListImpl_newPath(depth - 1, value)
                _temp5 = jo_Some1(jo_ListImpl_Internal(jo_ListImpl_copyAppendNode(children, newBranch)))

            _temp8 = _temp5
        else:
            _temp8 = jo_py_runtime_abort("Unhandled match at line 480")

        _temp11 = _temp8

    return _temp11

def jo_py_builtins():
    return __import__("importlib").import_module("builtins")

def jo_py_List_D_get(this, i):
    return this[i]

def jo_py_open(file, mode, encoding):
    return jo_py_builtins().open(file, mode, encoding=encoding)

def jo_py_runtime_builtins():
    return __import__("importlib").import_module("builtins")

def jo_py_runtime_RefArray_create(size):
    result = jo_py_runtime_builtins().list()
    i = 0

    while i < size:
        result.append(None)
        i = i + 1

    return result

def jo_py_runtime_RefArray_get(arr, i):
    return arr[i]

def jo_py_runtime_RefArray_size(arr):
    return jo_py_runtime_builtins().len(arr)

def jo_py_runtime_RefArray_set(arr, i, elem):
    arr[i] = elem
    None
    return None

class jo_py_runtime_StringIterator:
    def __init__(self, iter1, nextValue):
        self.iter = iter1
        self.nextValue = nextValue
        self

    def hasNext(self):
        return not self.nextValue is None

    def next(self):
        _temp1 = self.hasNext()
        _temp = jo_py_runtime_StringIterator_D_next_D_lambda()
        jo_assert(_temp1, lambda *args: _temp.apply(*args))
        current = self.nextValue
        self.nextValue = jo_py_runtime_builtins().next(self.iter, None)
        return jo_py_runtime_builtins().ord(current)

class jo_py_runtime_StringIterator_D_next_D_lambda:
    def __init__(self):
        self

    def apply(self):
        return "String iterator exhausted"

def jo_py_runtime_StringOps_iterator(s):
    iterPy = jo_py_runtime_builtins().iter(s)
    firstVal = jo_py_runtime_builtins().next(iterPy, None)
    return jo_py_runtime_StringIterator(iterPy, firstVal)

def jo_py_runtime_ParamSupport_emptyCtx():
    return None

def jo_py_runtime_ParamSupport_getParam(ctx, key):
    cur = ctx

    while not cur is None:
        if cur[1] is key:
            return cur[2]
        else:
            pass

        cur = cur[0]

    raise Exception("Unbound parameter " + jo_py_runtime_builtins().str(key))

def jo_py_runtime_ParamSupport_startBatch(ctx, count):
    b = jo_py_runtime_builtins().list()
    b.append(ctx)
    return b

def jo_py_runtime_ParamSupport_addBinding(batch, key, value):
    lst = jo_py_runtime_builtins().list()
    lst.append(batch[0])
    lst.append(key)
    lst.append(value)
    batch[0] = jo_py_runtime_builtins().tuple(lst)
    None
    return None

def jo_py_runtime_ParamSupport_finish(batch):
    return batch[0]

def jo_py_runtime_start():
    sysModule = __import__("importlib").import_module("sys")
    argv = sysModule.argv
    argc = jo_py_runtime_builtins().len(argv)
    argList = jo_py_runtime_builtins().list()
    argIdx = 1

    while argIdx < argc:
        argList.append(jo_py_List_D_get(argv, argIdx))
        argIdx = argIdx + 1

    argsArr = argList
    _temp = jo_py_runtime_start_D_lambda()
    stdout = lambda *args: _temp.apply(*args)
    _temp1 = jo_py_runtime_start_D_lambda1(sysModule)
    stderr = lambda *args: _temp1.apply(*args)
    __ctx0 = jo_py_runtime_ParamSupport_emptyCtx()
    arg_jo_IO_stdout = stdout
    arg_jo_IO_stderr = stderr
    arg_jo_IO_args = argsArr
    __ctxBatch = jo_py_runtime_ParamSupport_startBatch(__ctx0, 3)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_jo_IO_stdout, arg_jo_IO_stdout)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_jo_IO_stderr, arg_jo_IO_stderr)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_jo_IO_args, arg_jo_IO_args)
    __ctx = jo_py_runtime_ParamSupport_finish(__ctxBatch)
    return sandbox_runtime_main(__ctx)

class jo_py_runtime_start_D_lambda:
    def __init__(self):
        self

    def apply(self, s):
        return jo_py_runtime_builtins().print(s, end=jo_compile_namedArg("suffix", ""), file=None)

class jo_py_runtime_start_D_lambda1:
    def __init__(self, sysModule):
        self.sysModule = sysModule
        self

    def apply(self, s):
        sysModule = self.sysModule
        return jo_py_runtime_builtins().print(s, end=jo_compile_namedArg("suffix", ""), file=sysModule.stderr)

def sandbox_runtime_main(__ctx):
    arg_harpe_approvals = harpe_interact_BrokerApprovals_connect()
    __ctxBatch = jo_py_runtime_ParamSupport_startBatch(__ctx, 1)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_harpe_approvals, arg_harpe_approvals)
    __ctx1 = jo_py_runtime_ParamSupport_finish(__ctxBatch)
    _temp1 = sandbox_runtime_auditLogger()
    _temp = sandbox_runtime_main_D_lambda(__ctx1)
    return harpe_logging_Logging_withLogger(_temp1, lambda *args: _temp.apply(*args))

class sandbox_runtime_main_D_lambda:
    def __init__(self, __ctx):
        self.__ctx = __ctx
        self

    def apply(self, __ctx1):
        __ctx = self.__ctx
        __ctxBatch2 = jo_py_runtime_ParamSupport_startBatch(__ctx, 1)
        jo_py_runtime_ParamSupport_addBinding(__ctxBatch2, _param_harpe_logging_logger, jo_py_runtime_ParamSupport_getParam(__ctx1, _param_harpe_logging_logger))
        __ctx2 = jo_py_runtime_ParamSupport_finish(__ctxBatch2)
        return sandbox_runtime_run(__ctx2)

def sandbox_runtime_run(__ctx):
    dbDsn = harpe_ffi_os().getenv("HARPE_DB_DSN", "")

    if dbDsn == "":
        raise Exception("sandbox: HARPE_DB_DSN was not set by the driver")
        None
    else:
        pass

    readStr = harpe_ffi_os().getenv("HARPE_SQL_READ", "")
    writeStr = harpe_ffi_os().getenv("HARPE_SQL_WRITE", "")
    readTables = sandbox_runtime_parseTableList(readStr)
    writeTables = sandbox_runtime_parseTableList(writeStr)
    if jo_String_D_startsWith(dbDsn, "sqlite:///"):
        _temp1 = sandbox_runtime_SqliteDriver(jo_String_D_split(dbDsn, "///").get(1))
    else:
        if jo_String_D_startsWith(dbDsn, "postgresql://") or jo_String_D_startsWith(dbDsn, "postgres://"):
            _temp = sandbox_runtime_PostgresDriver(dbDsn)
        else:
            raise Exception("sandbox: unsupported DB DSN scheme: " + dbDsn)

        _temp1 = _temp

    driver = _temp1
    sqlCap = sandbox_runtime_SqlCapImpl(driver, readTables, writeTables)
    arg_sandbox_api_sql = sqlCap
    __ctxBatch = jo_py_runtime_ParamSupport_startBatch(__ctx, 1)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_sandbox_api_sql, arg_sandbox_api_sql)
    __ctx1 = jo_py_runtime_ParamSupport_finish(__ctxBatch)
    return sandbox_guest_runTask(__ctx1)

def sandbox_runtime_parseTableList(s):
    if jo_String_D_trim(s) == "":
        _temp4 = jo_List(jo_List_empty())
    else:
        _temp2 = jo_String_D_split(s, ",")
        _temp1 = sandbox_runtime_parseTableList_D_lambda1()
        _temp3 = _temp2.map(lambda *args: _temp1.apply(*args))
        _temp = sandbox_runtime_parseTableList_D_lambda()
        _temp4 = _temp3.select(lambda *args: _temp.apply(*args))

    return _temp4

class sandbox_runtime_parseTableList_D_lambda:
    def __init__(self):
        self

    def apply(self, t):
        return jo_String_D__bang_eq(t, "")

class sandbox_runtime_parseTableList_D_lambda1:
    def __init__(self):
        self

    def apply(self, t):
        return jo_String_D_trim(t)

class sandbox_runtime_SqlCapImpl:
    def __init__(self, driver, readTables, writeTables):
        self.driver = driver
        self.readTables = readTables
        self.writeTables = writeTables
        self

    def allowedTables(self):
        all1 = jo_List(jo_List_empty())
        _D_iter = self.readTables.iterator()

        while _D_iter.hasNext():
            scrut = _D_iter.next()
            t = scrut

            if not all1.contains(t, sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda()):
                all1 = all1._plus(t)
            else:
                pass
        _D_iter1 = self.writeTables.iterator()

        while _D_iter1.hasNext():
            scrut1 = _D_iter1.next()
            t1 = scrut1

            if not all1.contains(t1, sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda1()):
                all1 = all1._plus(t1)
            else:
                pass
        _temp1 = all1
        _temp = sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda3()
        return _temp1.sortBy(lambda *args: _temp.apply(*args), sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda2())

class sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda:
    def __init__(self):
        self

    def equal(self, p0, p1):
        return p0 == p1

class sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda1:
    def __init__(self):
        self

    def equal(self, p0, p1):
        return p0 == p1

class sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda3:
    def __init__(self):
        self

    def apply(self, t):
        return t

class sandbox_runtime_SqlCapImpl_D_allowedTables_D_lambda2:
    def __init__(self):
        self

    def compare(self, p0, p1):
        return jo_String_D_compareTo(p0, p1)

def sandbox_runtime_auditLogger():
    path = harpe_ffi_os().getenv("HARPE_AUDIT_LOG", "")
    return harpe_logging_Logging_discard() if path == "" else harpe_logging_JsonlLogger(path)

class sandbox_runtime_SqliteDriver:
    def __init__(self, path):
        self.path = path
        self

class sandbox_runtime_PostgresDriver:
    def __init__(self, dsn):
        self.dsn = dsn
        self

def harpe_ffi_os():
    return __import__("importlib").import_module("os")

class harpe_interact_BrokerApprovals:
    def __init__(self, path):
        self.path = path
        self.client = harpe_broker_Broker_connect(self.path)
        self.lock = harpe_ffi_threading().Lock()
        self

def harpe_interact_BrokerApprovals_connect():
    path = harpe_ffi_os().getenv("HARPE_BROKER_SOCKET", "")
    return harpe_interact_UnavailableApprovals() if path == "" else harpe_interact_BrokerApprovals(path)

class harpe_interact_UnavailableApprovals:
    def __init__(self):
        self

def harpe_logging_Logging_discard():
    return _singleton_harpe_logging_NullLogger

def harpe_logging_Logging_withLogger(backend, work):
    __ctx0 = jo_py_runtime_ParamSupport_emptyCtx()
    arg_harpe_logging_logger = harpe_logging_SerialLogger(backend)
    __ctxBatch = jo_py_runtime_ParamSupport_startBatch(__ctx0, 1)
    jo_py_runtime_ParamSupport_addBinding(__ctxBatch, _param_harpe_logging_logger, arg_harpe_logging_logger)
    __ctx = jo_py_runtime_ParamSupport_finish(__ctxBatch)
    result = work(__ctx)
    backend.close()
    return result

def harpe_logging_openLog(path):
    dir1 = harpe_ffi_os().path.dirname(path)

    if jo_String_D__bang_eq(dir1, ""):
        harpe_util_File_ensureDir(dir1)
    else:
        pass

    return jo_py_open(path, "a", None)

class harpe_logging_JsonlLogger:
    def __init__(self, path):
        self.path = path
        self.out = harpe_logging_openLog(path)
        self

    def close(self):
        self.out.close()
        return None

def jo_Sorting_sortArray(arr, from1, to, ord1):
    if from1 < to:
        mid = from1 + int((to - from1) / 2)
        jo_Sorting_sortArray(arr, from1, mid, ord1)
        jo_Sorting_sortArray(arr, mid + 1, to, ord1)
        _temp = jo_Sorting_merge(arr, from1, mid, to, ord1)
    else:
        pass
        _temp = None

    return _temp

def jo_Sorting_merge(arr, from1, mid, to, ord1):
    n = to - from1 + 1
    temp = jo_py_runtime_RefArray_create(n)
    li = from1
    ri = mid + 1
    k = 0

    while li <= mid and ri <= to:
        if ord1.compare(jo_py_runtime_RefArray_get(arr, li), jo_py_runtime_RefArray_get(arr, ri)) <= 0:
            jo_py_runtime_RefArray_set(temp, k, jo_py_runtime_RefArray_get(arr, li))
            li = li + 1
        else:
            jo_py_runtime_RefArray_set(temp, k, jo_py_runtime_RefArray_get(arr, ri))
            ri = ri + 1

        k = k + 1

    while li <= mid:
        jo_py_runtime_RefArray_set(temp, k, jo_py_runtime_RefArray_get(arr, li))
        li = li + 1
        k = k + 1

    while ri <= to:
        jo_py_runtime_RefArray_set(temp, k, jo_py_runtime_RefArray_get(arr, ri))
        ri = ri + 1
        k = k + 1

    i = 0

    while i < n:
        jo_py_runtime_RefArray_set(arr, from1 + i, jo_py_runtime_RefArray_get(temp, i))
        i = i + 1

    return None

class harpe_broker_Broker_Client:
    def __init__(self, sock):
        self.sock = sock
        self

def harpe_broker_Broker_connect(path):
    sock = harpe_util_UnixSocket_open()
    sock.connect(path)
    return harpe_broker_Broker_Client(sock)

def harpe_util_UnixSocket_open():
    return harpe_ffi_socket().socket(harpe_ffi_socket().AF_UNIX, harpe_ffi_socket().SOCK_STREAM)

def harpe_util_File_ensureDir(path):
    return harpe_ffi_os().makedirs(path, exist_ok=jo_compile_namedArg("exist_ok", True))

def harpe_ffi_socket():
    return __import__("importlib").import_module("socket")

def harpe_ffi_threading():
    return __import__("importlib").import_module("threading")

class harpe_logging_NullLogger:
    def close(self):
        return None

class harpe_logging_SerialLogger:
    def __init__(self, inner):
        self.inner = inner
        self.lock = harpe_ffi_threading().Lock()
        self

    def close(self):
        return self.inner.close()

# Entry point
_param_sandbox_api_sql = "sandbox.api.sql"
_param_harpe_approvals = "harpe.approvals"
_param_jo_IO_stdout = "jo.IO.stdout"
_param_jo_IO_stderr = "jo.IO.stderr"
_param_jo_IO_args = "jo.IO.args"
_param_harpe_logging_logger = "harpe.logging.logger"
_singleton_jo_None = jo_None()
_singleton_harpe_logging_NullLogger = harpe_logging_NullLogger()
jo_py_runtime_start()
