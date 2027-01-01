#import <Foundation/Foundation.h>
#include <stdio.h>
int main(int argc, const char **argv) {
    @autoreleasepool {
        if (argc != 4) return 1;
        for (int i = 1; i < argc; i++) {
            NSString *file = [NSString stringWithUTF8String:argv[i]];
            NSString *data = [NSString stringWithContentsOfFile:file encoding:NSUTF8StringEncoding error:NULL];
            if (!data) return 1;
            NSString *pattern;
            if ([file hasSuffix:@".stoverride"]) {
                pattern = [[[data componentsSeparatedByString:@"- match: '"][1] componentsSeparatedByString:@"'"] firstObject];
            } else {
            NSString *line = [[[data componentsSeparatedByString:@"[Script]\n"][1] componentsSeparatedByString:@"\n"] firstObject];
            pattern = [line hasPrefix:@"http-response"] ? [line componentsSeparatedByString:@" "][1] :
                 [[line componentsSeparatedByString:@"pattern="][1] componentsSeparatedByString:@","][0];
            }
            NSError *e = nil;
            NSRegularExpression *rx = [NSRegularExpression regularExpressionWithPattern:pattern options:0 error:&e];
            if (e || !rx) return 2;
            NSString *valid = @"https://a.b.oca.nflxvideo.net/?o=1&v=1&e=4&t=SIMULATED";
            for (NSString *s in @[valid,[valid stringByReplacingOccurrencesOfString:@".net/" withString:@".net.example/"],
                [valid stringByReplacingOccurrencesOfString:@"/?" withString:@"/v.m4s?"]]) {
                BOOL hit = [rx firstMatchInString:s options:0 range:NSMakeRange(0,s.length)] != nil;
                if (hit != [s isEqualToString:valid]) return 3;
            }
            printf("Foundation regex PASS %s\n",argv[i]);
        }
    }
    return 0;
}
