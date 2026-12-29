import { transformSync } from '@babel/core';
import { act, renderHook } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { useRef } from 'react';

it('keeps the compiled inquiry hook order stable when a validation message appears', () => {
  const filename = resolve(process.cwd(), 'src/features/support/hooks/useInquiryValidation.ts');
  const compiled = transformSync(readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript'] },
    plugins: ['babel-plugin-react-compiler'],
  })!.code!;
  expect(compiled).toContain('react/compiler-runtime');
  const executable = transformSync(compiled, {
    filename,
    babelrc: false,
    configFile: false,
    presets: ['babel-preset-expo'],
  })!.code!;
  const module = { exports: {} as typeof import('../hooks/useInquiryValidation') };
  new Function('require', 'module', 'exports', executable)(require, module, module.exports);
  const { result } = renderHook(() => module.exports.useInquiryValidation(useRef(false)));

  act(() => {
    result.current.validate('', '');
  });
  expect(result.current.fieldProps('content', jest.fn()).error).toBe('문의 내용을 입력해주세요.');
});
