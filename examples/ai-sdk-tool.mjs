#!/usr/bin/env node
/**
 * AI SDK host wiring smoke example.
 *
 * Prints the tool name and personal preset prompt length.
 * The Vercel AI SDK package renders the same tool definition
 * as a tool part in a React host application.
 */
import { iuiSystemPrompt, iuiTool } from "@intelligent-ui/core/agent";

const tool = iuiTool({ preset: "personalAgent" });
console.log(tool.function.name);
console.log(iuiSystemPrompt({ preset: "personalAgent" }).length);
