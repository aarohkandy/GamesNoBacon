"""Writes basis_transcoder.js with the two spots that build functions from strings replaced by plain closures.
Same behaviour, but it runs under a Content-Security-Policy without 'unsafe-eval'."""
import sys
src, out = sys.argv[1:]
s = open(src).read()

def swap(start, end, new):
    global s
    assert s.count(start) == 1, (s.count(start), start)
    i = s.index(start); j = s.index(end, i) + len(end)
    s = s[:i] + new + s[j:]

# embind: the function JavaScript calls to reach a C++ method
swap('let[args,invokerFnBody]=createJsInvoker(', 'var invokerFn=newFunc(Function,args)(...closureArgs);',
     'var first=isClassMethodFunc?1:2;'
     'var invokerFn=function(...given){'
     "if(given.length!==argCount-2){throwBindingError('function '+humanName+' called with '+given.length+' arguments, expected '+(argCount-2))}"
     'var destructors=needsDestructorStack?[]:null;'
     "var wired=isClassMethodFunc?[argTypes[1]['toWireType'](destructors,this)]:[];"
     "for(var i=0;i<argCount-2;++i){wired.push(argTypes[i+2]['toWireType'](destructors,given[i]))}"
     'var rv=cppInvokerFunc(cppTargetFunc,...wired);'
     'if(needsDestructorStack){runDestructors(destructors)}'
     'else{for(var i=first;i<argTypes.length;++i){if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(wired[i-first])}}}'
     "if(returns){return argTypes[0]['fromWireType'](rv)}};")
# emval: the function C++ calls to reach a JavaScript method
swap('var functionBody=`return function (obj, func, destructorsRef, args) {\\n`;', 'var invokerFunction=newFunc(Function,params)(...args);',
     'var invokerFunction=function(obj,func,destructorsRef,args){'
     'var list=kind===0?[obj]:[],offset=0;'
     "for(var i=0;i<argCount;++i){list.push(types[i]['readValueFromPointer'](args+offset));offset+=types[i]['argPackAdvance']}"
     'var rv=kind===1?new func(...list):func.call(...list);'
     'if(!retType.isVoid){return emval_returnValue(retType,destructorsRef,rv)}};')
# now unused: the two helpers that wrote and compiled the text
swap('function newFunc(constructor,argumentList){', 'function craftInvokerFunction(', 'function craftInvokerFunction(')
swap('var closureArgs=[humanName,throwBindingError,', 'var first=isClassMethodFunc?1:2;', 'var first=isClassMethodFunc?1:2;')
for bad in ('newFunc', 'new Function', 'eval(', 'Function,'):
    assert bad not in s, bad
open(out, 'w').write(s)
