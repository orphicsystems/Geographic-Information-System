"""Exact transport values are explicit tagged records; native serializers stay native."""
from fractions import Fraction
import re

def exact(value):
    if type(value) is not dict or set(value)!={'kind','numerator','denominator'} or value['kind']!='rational':
        raise ValueError('explicit-rational-required')
    n,d=value['numerator'],value['denominator']
    if type(n) is not str or type(d) is not str or len(n)>129 or len(d)>128:
        raise ValueError('rational-bound')
    if not re.fullmatch(r'0|-?[1-9][0-9]*',n) or not re.fullmatch(r'[1-9][0-9]*',d):
        raise ValueError('rational-integer-encoding')
    return Fraction(int(n),int(d))

def decimal(value):
    if type(value) is not dict or set(value)!={'kind','value'} or value['kind']!='decimal':raise ValueError('explicit-decimal-required')
    text=value['value']
    if type(text) is not str or len(text)>128 or not re.fullmatch(r'-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?',text):raise ValueError('decimal-encoding')
    return Fraction(text)
